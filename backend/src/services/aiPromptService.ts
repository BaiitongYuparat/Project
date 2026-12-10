import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { invalidatePromptCache } from "./aiPromptRuntime";
import {
  DEFAULT_AI_PROMPTS,
  buildPromptSnapshot,
  ensureDefaultPrompts,
  type AIPromptVariable,
} from "./aiPromptDefaults";

// ---------- error ที่ controller เอา statusCode ไปตอบได้ ----------
export class AIPromptError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AIPromptError";
    this.statusCode = statusCode;
  }
}

export type AIPromptDto = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  system_prompt: string;
  user_prompt_template: string;
  variables: AIPromptVariable[];
  model: string;
  temperature: number;
  max_output_tokens: number;
  response_format: "JSON" | "TEXT";
  response_schema: unknown | null;
  status: "DRAFT" | "PUBLISHED";
  published_version: number | null;
  has_unpublished_changes: boolean;
  updated_by: { id: string; name: string | null } | null;
  created_at: string;
  updated_at: string;
};

export type AIPromptVersionDto = {
  id: string;
  version: number;
  snapshot: Record<string, unknown>;
  change_note: string | null;
  created_by: { id: string; name: string | null } | null;
  created_at: string;
};

export type AIPromptDraftInput = {
  system_prompt: string;
  user_prompt_template: string;
  variables: AIPromptVariable[];
  model: string;
  temperature: number;
  max_output_tokens: number;
  response_format: "JSON" | "TEXT";
  response_schema: unknown | null;
};

type PromptRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  system_prompt: string;
  user_prompt_template: string;
  variables: Prisma.JsonValue;
  model: string;
  temperature: Prisma.Decimal;
  max_output_tokens: number;
  response_format: string;
  response_schema: Prisma.JsonValue | null;
  status: "DRAFT" | "PUBLISHED";
  published_version: number | null;
  has_unpublished_changes: boolean;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
};

// ---------- helpers ----------

const parseOptionalJson = (value: unknown): unknown | null => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      throw new AIPromptError("response_schema ต้องเป็น JSON ที่ถูกต้อง");
    }
  }
  return value;
};

const asDbJson = (value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull =>
  value === null || value === undefined
    ? Prisma.DbNull
    : (value as Prisma.InputJsonValue);

const requireText = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new AIPromptError(`${field} ห้ามว่าง`);
  }
  return value;
};

const toResponseFormat = (value: unknown): "JSON" | "TEXT" => {
  if (value === "JSON" || value === "TEXT") return value;
  throw new AIPromptError("response_format ต้องเป็น JSON หรือ TEXT");
};

const normalizeNumber = (
  value: unknown,
  field: string,
  min: number,
  max: number
): number => {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new AIPromptError(`${field} ต้องอยู่ระหว่าง ${min}–${max}`);
  }
  return num;
};

const normalizeVariables = (value: unknown): AIPromptVariable[] => {
  if (!Array.isArray(value)) {
    throw new AIPromptError("variables ต้องเป็น array");
  }

  return value.map((raw, index) => {
    if (!raw || typeof raw !== "object") {
      throw new AIPromptError(`variables[${index}] ไม่ถูกต้อง`);
    }
    const item = raw as Record<string, unknown>;
    const name = requireText(item.name, `variables[${index}].name`).trim();
    const label = requireText(item.label, `variables[${index}].label`).trim();

    return {
      name,
      label,
      description:
        typeof item.description === "string" && item.description.trim()
          ? item.description.trim()
          : undefined,
      required: item.required !== false,
      example:
        typeof item.example === "string" && item.example
          ? item.example
          : undefined,
      type: item.type === "image" ? "image" : "text",
    };
  });
};

export const parseDraftInput = (body: Record<string, unknown>): AIPromptDraftInput => ({
  system_prompt:
    typeof body.system_prompt === "string" ? body.system_prompt : "",
  user_prompt_template: requireText(
    body.user_prompt_template,
    "user_prompt_template"
  ),
  variables: normalizeVariables(body.variables ?? []),
  model:
    typeof body.model === "string" && body.model.trim()
      ? body.model.trim()
      : "gemini-3.5-flash-lite",
  temperature: normalizeNumber(body.temperature ?? 0, "temperature", 0, 2),
  max_output_tokens: Math.round(
    normalizeNumber(
      body.max_output_tokens ?? 2048,
      "max_output_tokens",
      256,
      8192
    )
  ),
  response_format: toResponseFormat(body.response_format ?? "JSON"),
  response_schema: parseOptionalJson(body.response_schema),
});

const snapshotFromRow = (row: PromptRow) => ({
  system_prompt: row.system_prompt,
  user_prompt_template: row.user_prompt_template,
  variables: row.variables,
  model: row.model,
  temperature: Number(row.temperature),
  max_output_tokens: row.max_output_tokens,
  response_format: row.response_format,
  response_schema: row.response_schema,
});

const toDto = (
  row: PromptRow,
  adminNames: Map<string, string | null>
): AIPromptDto => ({
  id: row.id,
  key: row.key,
  name: row.name,
  description: row.description,
  system_prompt: row.system_prompt,
  user_prompt_template: row.user_prompt_template,
  variables: (row.variables as unknown as AIPromptVariable[]) ?? [],
  model: row.model,
  temperature: Number(row.temperature),
  max_output_tokens: row.max_output_tokens,
  response_format: row.response_format === "TEXT" ? "TEXT" : "JSON",
  response_schema: row.response_schema,
  status: row.status,
  published_version: row.published_version,
  has_unpublished_changes: row.has_unpublished_changes,
  updated_by: row.updated_by
    ? { id: row.updated_by, name: adminNames.get(row.updated_by) ?? null }
    : null,
  created_at: row.created_at.toISOString(),
  updated_at: row.updated_at.toISOString(),
});

const getAdminNames = async (ids: string[]) => {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map<string, string | null>();

  const admins = await prisma.admin.findMany({
    where: { id: { in: unique } },
    select: { id: true, name: true },
  });

  return new Map(
    admins.map((admin) => [admin.id, admin.name] as [string, string | null])
  );
};

const findPromptOrThrow = async (id: string) => {
  const row = await prisma.aiPrompt.findUnique({ where: { id } });
  if (!row) throw new AIPromptError("ไม่พบ prompt ที่ต้องการ", 404);
  return row as PromptRow;
};

// ---------- queries ----------

// ตรวจ/สร้าง prompt เริ่มต้นครั้งเดียวต่อ process (กันกรณีสร้างตารางใหม่แต่ยังไม่ได้รัน seed)
let defaultsEnsured = false;

export const listPrompts = async (): Promise<AIPromptDto[]> => {
  if (!defaultsEnsured) {
    try {
      await ensureDefaultPrompts(prisma);
      defaultsEnsured = true;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2021"
      ) {
        throw new AIPromptError(
          "ยังไม่มีตาราง ai_prompts ในฐานข้อมูล — รัน `npx prisma migrate deploy` ก่อน",
          500
        );
      }
      throw error;
    }
  }

  const rows = (await prisma.aiPrompt.findMany({
    orderBy: { created_at: "asc" },
  })) as PromptRow[];

  const adminNames = await getAdminNames(
    rows.map((row) => row.updated_by ?? "").filter(Boolean)
  );

  return rows.map((row) => toDto(row, adminNames));
};

export const getPrompt = async (id: string): Promise<AIPromptDto> => {
  const row = await findPromptOrThrow(id);
  const adminNames = await getAdminNames(
    row.updated_by ? [row.updated_by] : []
  );
  return toDto(row, adminNames);
};

// ---------- mutations ----------

export const saveDraft = async (
  id: string,
  input: AIPromptDraftInput,
  adminId: string
): Promise<AIPromptDto> => {
  await findPromptOrThrow(id);

  const updated = (await prisma.aiPrompt.update({
    where: { id },
    data: {
      system_prompt: input.system_prompt,
      user_prompt_template: input.user_prompt_template,
      variables: input.variables as unknown as Prisma.InputJsonValue,
      model: input.model,
      temperature: input.temperature,
      max_output_tokens: input.max_output_tokens,
      response_format: input.response_format,
      response_schema: asDbJson(input.response_schema),
      has_unpublished_changes: true,
      updated_by: adminId,
    },
  })) as PromptRow;

  const adminNames = await getAdminNames([adminId]);
  return toDto(updated, adminNames);
};

export const publishPrompt = async (
  id: string,
  changeNote: string | null,
  adminId: string
): Promise<{ prompt: AIPromptDto; version: AIPromptVersionDto }> => {
  const row = await findPromptOrThrow(id);

  const result = await prisma.$transaction(async (tx) => {
    const latest = await tx.aiPromptVersion.findFirst({
      where: { prompt_id: id },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const nextVersion = (latest?.version ?? 0) + 1;
    const snapshot = snapshotFromRow(row);

    const version = await tx.aiPromptVersion.create({
      data: {
        prompt_id: id,
        version: nextVersion,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        change_note: changeNote?.trim() || null,
        created_by: adminId,
      },
    });

    const updated = await tx.aiPrompt.update({
      where: { id },
      data: {
        status: "PUBLISHED",
        published_version: nextVersion,
        has_unpublished_changes: false,
        updated_by: adminId,
      },
    });

    return { updated: updated as PromptRow, version };
  });

  invalidatePromptCache(row.key);

  const adminNames = await getAdminNames([adminId]);
  return {
    prompt: toDto(result.updated, adminNames),
    version: {
      id: result.version.id,
      version: result.version.version,
      snapshot: result.version.snapshot as unknown as Record<string, unknown>,
      change_note: result.version.change_note,
      created_by: {
        id: adminId,
        name: adminNames.get(adminId) ?? null,
      },
      created_at: result.version.created_at.toISOString(),
    },
  };
};

export const listVersions = async (id: string): Promise<AIPromptVersionDto[]> => {
  await findPromptOrThrow(id);

  const versions = await prisma.aiPromptVersion.findMany({
    where: { prompt_id: id },
    orderBy: { version: "desc" },
  });

  const adminNames = await getAdminNames(
    versions.map((version) => version.created_by ?? "").filter(Boolean)
  );

  return versions.map((version) => ({
    id: version.id,
    version: version.version,
    snapshot: version.snapshot as unknown as Record<string, unknown>,
    change_note: version.change_note,
    created_by: version.created_by
      ? {
          id: version.created_by,
          name: adminNames.get(version.created_by) ?? null,
        }
      : null,
    created_at: version.created_at.toISOString(),
  }));
};

/** ย้อนกลับเวอร์ชันเก่า = โหลด snapshot ลงฉบับร่าง (ยังไม่ publish) */
export const restoreVersion = async (
  id: string,
  versionId: string,
  adminId: string
): Promise<AIPromptDto> => {
  await findPromptOrThrow(id);

  const version = await prisma.aiPromptVersion.findFirst({
    where: { id: versionId, prompt_id: id },
  });

  if (!version) throw new AIPromptError("ไม่พบเวอร์ชันที่ต้องการ", 404);

  const updated = (await prisma.aiPrompt.update({
    where: { id },
    data: {
      ...draftFieldsFromSnapshot(version.snapshot),
      has_unpublished_changes: true,
      updated_by: adminId,
    },
  })) as PromptRow;

  const adminNames = await getAdminNames([adminId]);
  return toDto(updated, adminNames);
};

/** แปลง snapshot (ของเวอร์ชัน/ค่าเริ่มต้น) เป็นฟิลด์ฉบับร่างใน ai_prompts */
const draftFieldsFromSnapshot = (value: unknown) => {
  const snapshot = (value ?? {}) as Record<string, unknown>;
  return {
    system_prompt: (snapshot.system_prompt as string) ?? "",
    user_prompt_template: (snapshot.user_prompt_template as string) ?? "",
    variables: (snapshot.variables ?? []) as Prisma.InputJsonValue,
    model: (snapshot.model as string) ?? "gemini-3.5-flash-lite",
    temperature: Number(snapshot.temperature ?? 0),
    max_output_tokens: Number(snapshot.max_output_tokens ?? 2048),
    response_format: snapshot.response_format === "TEXT" ? "TEXT" : "JSON",
    response_schema: asDbJson(snapshot.response_schema),
  };
};

/**
 * ลบฉบับร่าง = ทิ้งการแก้ไขที่ยังไม่เผยแพร่
 * - เคยเผยแพร่แล้ว → กลับไปเท่ากับเวอร์ชันที่ AI ใช้งานอยู่ (published_version)
 * - ยังไม่เคยเผยแพร่ → กลับไปเป็นค่าเริ่มต้นของระบบ (aiPromptDefaults)
 * prompt ไม่หายจากรายการ และไม่กระทบ AI ที่ใช้งานจริง
 */
export const discardDraft = async (
  id: string,
  adminId: string
): Promise<AIPromptDto> => {
  const row = await findPromptOrThrow(id);

  let snapshot: unknown = null;
  if (row.published_version !== null) {
    const version = await prisma.aiPromptVersion.findUnique({
      where: {
        prompt_id_version: { prompt_id: id, version: row.published_version },
      },
    });
    snapshot = version?.snapshot ?? null;
  } else {
    const fallback = DEFAULT_AI_PROMPTS.find((prompt) => prompt.key === row.key);
    snapshot = fallback ? buildPromptSnapshot(fallback) : null;
  }

  if (!snapshot) {
    throw new AIPromptError("ไม่พบเวอร์ชันที่จะย้อนกลับ — ลบฉบับร่างไม่ได้", 409);
  }

  const updated = (await prisma.aiPrompt.update({
    where: { id },
    data: {
      ...draftFieldsFromSnapshot(snapshot),
      has_unpublished_changes: false,
      updated_by: adminId,
    },
  })) as PromptRow;

  const adminNames = await getAdminNames([adminId]);
  return toDto(updated, adminNames);
};

/** ใช้ใน test playground — โหลด row ดิบ (ไม่ต้องเป็น published) */
export const getPromptRowForTest = async (id: string) => findPromptOrThrow(id);

// เทียบ snapshot แบบไม่สนลำดับ key (ใช้เช็คว่าฉบับร่างต่างจากเวอร์ชันที่ใช้งานอยู่ไหม)
const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableStringify(
            (value as Record<string, unknown>)[key]
          )}`
      )
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
};

/**
 * เลือกเวอร์ชันที่จะใช้งานจริง (runtime ใช้ snapshot ของ published_version)
 * ไม่แตะฉบับร่าง — แค่สลับเวอร์ชันที่ AI ใช้ แล้วล้าง cache ให้มีผลทันที
 */
export const activateVersion = async (
  id: string,
  versionId: string,
  adminId: string
): Promise<AIPromptDto> => {
  const row = await findPromptOrThrow(id);

  const version = await prisma.aiPromptVersion.findFirst({
    where: { id: versionId, prompt_id: id },
  });

  if (!version) throw new AIPromptError("ไม่พบเวอร์ชันที่ต้องการ", 404);

  const draftDiffers =
    stableStringify(snapshotFromRow(row)) !== stableStringify(version.snapshot);

  const updated = (await prisma.aiPrompt.update({
    where: { id },
    data: {
      status: "PUBLISHED",
      published_version: version.version,
      has_unpublished_changes: draftDiffers,
      updated_by: adminId,
    },
  })) as PromptRow;

  invalidatePromptCache(row.key);

  const adminNames = await getAdminNames([adminId]);
  return toDto(updated, adminNames);
};
