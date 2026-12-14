import { prisma } from "../../lib/prisma";
import {
  DEFAULT_AI_PROMPTS,
  DEFAULT_GEMINI_MODEL,
  type AIPromptVariable,
} from "./aiPromptDefaults";

// runtime ของ prompt: อ่านเฉพาะเวอร์ชันที่ "เผยแพร่แล้ว" จาก DB
// ถ้า DB ยังไม่มีข้อมูล (ยังไม่ seed) จะ fallback ไปค่าเริ่มต้นใน aiPromptDefaults
// เพื่อไม่ให้ฟีเจอร์ AI ล่มทั้งระบบ

export type AIPromptKey =
  | "BODY_IMAGE_QUALITY"
  | "PRODUCT_IMAGE_QUALITY"
  | "BODY_TYPE_ANALYSIS"
  | "MIX_AND_MATCH"
  | "IMAGE_SEARCH"
  | "IMAGE_SEARCH_RERANK";

export type RuntimePrompt = {
  key: string;
  name: string;
  system_prompt: string;
  user_prompt_template: string;
  variables: AIPromptVariable[];
  model: string;
  temperature: number;
  max_output_tokens: number;
  response_format: "JSON" | "TEXT";
  response_schema: unknown | null;
  version: number | null;
  source: "db" | "default";
};

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { data: RuntimePrompt; expiresAt: number }>();

const toResponseFormat = (value: unknown): "JSON" | "TEXT" =>
  value === "TEXT" ? "TEXT" : "JSON";

const fallbackPrompt = (key: string): RuntimePrompt | null => {
  const fallback = DEFAULT_AI_PROMPTS.find((p) => p.key === key);
  if (!fallback) return null;

  return {
    key: fallback.key,
    name: fallback.name,
    system_prompt: fallback.system_prompt,
    user_prompt_template: fallback.user_prompt_template,
    variables: fallback.variables,
    model: fallback.model ?? DEFAULT_GEMINI_MODEL,
    temperature: fallback.temperature ?? 0,
    max_output_tokens: fallback.max_output_tokens ?? 2048,
    response_format: fallback.response_format ?? "JSON",
    response_schema: fallback.response_schema ?? null,
    version: fallback.status === "PUBLISHED" ? 1 : null,
    source: "default",
  };
};

/**
 * ดึง prompt ที่เผยแพร่แล้วของ key นั้น (มี in-memory cache 60 วินาที)
 * ลำดับ: snapshot ของ published_version → ค่าเริ่มต้นในโค้ด (ถ้า DB ว่าง)
 */
export const getPublishedPrompt = async (key: AIPromptKey): Promise<RuntimePrompt> => {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let runtime: RuntimePrompt | null = null;

  try {
    const prompt = await prisma.aiPrompt.findUnique({ where: { key } });

    if (prompt && prompt.published_version !== null) {
      const version = await prisma.aiPromptVersion.findUnique({
        where: {
          prompt_id_version: {
            prompt_id: prompt.id,
            version: prompt.published_version,
          },
        },
      });

      const snapshot = (version?.snapshot ??
        {}) as unknown as Record<string, unknown>;

      runtime = {
        key: prompt.key,
        name: prompt.name,
        system_prompt:
          (snapshot.system_prompt as string | undefined) ?? prompt.system_prompt,
        user_prompt_template:
          (snapshot.user_prompt_template as string | undefined) ??
          prompt.user_prompt_template,
        variables: (snapshot.variables as AIPromptVariable[] | undefined) ??
          (prompt.variables as AIPromptVariable[]),
        model: (snapshot.model as string | undefined) ?? prompt.model,
        temperature: Number(snapshot.temperature ?? prompt.temperature),
        max_output_tokens:
          (snapshot.max_output_tokens as number | undefined) ??
          prompt.max_output_tokens,
        response_format: toResponseFormat(
          snapshot.response_format ?? prompt.response_format
        ),
        response_schema:
          snapshot.response_schema ?? prompt.response_schema ?? null,
        version: prompt.published_version,
        source: "db",
      };
    }
  } catch (error) {
    // DB ล่มไม่ควรทำให้ AI ทั้งระบบล่ม — ตกไปใช้ค่า default
    console.error(`[aiPromptRuntime] failed to load "${key}":`, error);
  }

  if (!runtime) {
    runtime = fallbackPrompt(key);

    if (!runtime) {
      throw new Error(`AI prompt "${key}" is not configured`);
    }

    console.warn(
      `[aiPromptRuntime] "${key}" ยังไม่มี prompt ที่เผยแพร่ใน DB — ใช้ค่าเริ่มต้นในโค้ด`
    );
  }

  cache.set(key, { data: runtime, expiresAt: Date.now() + CACHE_TTL_MS });
  return runtime;
};

/** ล้าง cache หลัง publish/restore — key ที่ไม่ระบุ = ล้างทั้งหมด */
export const invalidatePromptCache = (key?: string) => {
  if (key) {
    cache.delete(key);
    return;
  }
  cache.clear();
};

// {{name}} — ไม่นับ {{else}} ซึ่งเป็นส่วนหนึ่งของ {{#if ...}}...{{else}}...{{/if}}
const PLACEHOLDER_PATTERN = /\{\{\s*(?!else\s*\}\})([\w.]+)\s*\}\}/g;

// ชื่อตัวแปรที่ใช้ในเงื่อนไข {{#if name == VALUE}}
const CONDITION_VARIABLE_PATTERN = /\{\{#if\s+([\w.]+)\s*==/g;

// {{#if name == VALUE}}...{{else}}...{{/if}} — เลือกข้อความตามค่าตัวแปร (ไม่รองรับ if ซ้อน)
const CONDITIONAL_PATTERN =
  /\{\{#if\s+([\w.]+)\s*==\s*([^}\s]+)\s*\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g;

/** แก้ block เงื่อนไขก่อนแทนค่าตัวแปร — ไม่ส่งค่ามา = เข้า else */
export const resolvePromptConditionals = (
  template: string,
  variables: Record<string, string>
): string =>
  template.replace(
    CONDITIONAL_PATTERN,
    (_match, name: string, expected: string, whenTrue: string, whenFalse?: string) =>
      (variables[name] ?? "").trim().toUpperCase() === expected.trim().toUpperCase()
        ? whenTrue
        : whenFalse ?? ""
  );

/** แทนที่ {{variable}} ด้วยค่าที่ส่งมา — ตัวแปรที่ไม่ส่งมาจะคง placeholder เดิมไว้ */
export const renderPromptTemplate = (
  template: string,
  variables: Record<string, string>
): string =>
  resolvePromptConditionals(template, variables).replace(PLACEHOLDER_PATTERN, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(variables, name)
      ? variables[name]
      : match
  );

/** รวม system + user prompt เป็นข้อความเดียว (system ว่างได้) */
export const composePromptText = (
  prompt: Pick<RuntimePrompt, "system_prompt" | "user_prompt_template">,
  variables: Record<string, string>
): string => {
  const rendered = renderPromptTemplate(prompt.user_prompt_template, variables);
  return prompt.system_prompt.trim()
    ? `${prompt.system_prompt.trim()}\n\n${rendered}`
    : rendered;
};

/** config ตอนเรียก Gemini ของ prompt ที่ตอบเป็น JSON — ใช้ร่วมทุก service */
export const jsonGenerationConfig = (prompt: RuntimePrompt) =>
  ({
    responseMimeType: "application/json",
    temperature: prompt.temperature,
    maxOutputTokens: prompt.max_output_tokens,
    ...(prompt.response_schema ? { responseSchema: prompt.response_schema } : {}),
  }) as never;

/** ตัวแปรที่ยังไม่ถูกแทนค่า — ใช้ตรวจก่อนเรียก AI และโชว์ใน UI */
export const findMissingVariables = (
  template: string,
  variables: Record<string, string>
): string[] => {
  return extractTemplateVariables(template).filter((name) => {
    const value = variables[name];
    return value === undefined || value === "";
  });
};

/** ชื่อตัวแปรทั้งหมดใน template — ทั้ง {{name}} และที่ใช้ใน {{#if name == ...}} */
export const extractTemplateVariables = (template: string): string[] => {
  const names = new Set<string>();
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    names.add(match[1]);
  }
  for (const match of template.matchAll(CONDITION_VARIABLE_PATTERN)) {
    names.add(match[1]);
  }
  return [...names];
};
