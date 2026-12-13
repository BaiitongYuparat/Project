import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";

// ---------- config (ai_configs, key = "alerts") — super admin ปรับได้ที่หน้า System ----------
const CONFIG_KEY = "alerts";

export type AlertConfig = {
  enabled: boolean;
  flood_per_min: number; // request ต่อนาที ต่อ IP/บัญชี
  auth_fail_per_5min: number; // login/auth ล้มเหลวต่อ IP ใน 5 นาที
  ai_fail_per_hour: number; // try-on FAILED ต่อชั่วโมง
  ai_cost_per_day: number; // ต้นทุน AI ต่อวัน (0 = ปิด)
};

export const DEFAULT_ALERT_CONFIG: AlertConfig = {
  enabled: true,
  flood_per_min: 120,
  auth_fail_per_5min: 10,
  ai_fail_per_hour: 10,
  ai_cost_per_day: 20,
};

const asInt = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const KEYS = Object.keys(DEFAULT_ALERT_CONFIG).filter((k) => k !== "enabled") as Array<
  Exclude<keyof AlertConfig, "enabled">
>;

const merge = (base: AlertConfig, input: Record<string, unknown>): AlertConfig => {
  const next = { ...base };
  if (typeof input.enabled === "boolean") next.enabled = input.enabled;
  for (const k of KEYS) {
    const v = asInt(input[k], k === "ai_cost_per_day" ? 0 : 1, 1_000_000);
    if (v !== null) next[k] = v;
  }
  return next;
};

// cache สั้น ๆ — middleware อ่านทุก request จึงไม่ยิง DB ทุกครั้ง
let cached: { at: number; value: AlertConfig } | null = null;
const CACHE_MS = 30_000;

export const getAlertConfig = async (): Promise<AlertConfig> => {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const row = await prisma.aiConfig.findUnique({ where: { key: CONFIG_KEY } });
  const value = merge(DEFAULT_ALERT_CONFIG, (row?.value ?? {}) as Record<string, unknown>);
  cached = { at: Date.now(), value };
  return value;
};

export const saveAlertConfig = async (
  input: Record<string, unknown>,
  adminId: string
): Promise<AlertConfig> => {
  const next = merge(await getAlertConfig(), input);
  await prisma.aiConfig.upsert({
    where: { key: CONFIG_KEY },
    create: { key: CONFIG_KEY, value: next, updated_by: adminId },
    update: { value: next, updated_by: adminId },
  });
  cached = { at: Date.now(), value: next };
  return next;
};

// ---------- raise / dedupe ----------
export type AlertType =
  | "API_FLOOD"
  | "AUTH_FAILURE"
  | "AI_ERROR_SPIKE"
  | "AI_COST_SPIKE"
  | "BRAND_STORE_URL_CHANGED";

type RaiseInput = {
  type: AlertType;
  severity: "INFO" | "WARN" | "CRITICAL";
  title: string;
  dedupeKey: string; // ต้นเหตุเดียวกัน เช่น "API_FLOOD:ip:1.2.3.4"
  detail?: Prisma.InputJsonValue;
};

const DEDUPE_WINDOW_MS = 15 * 60_000;

// สร้าง alert ใหม่ หรือถ้ามีของเดิม (ยังไม่ RESOLVED, เห็นล่าสุดไม่เกิน 15 นาที) ให้เพิ่ม count + อัปเดต last_seen
// (สถานะ ACKNOWLEDGED เลิกใช้แล้ว — เหลือแค่ NEW / RESOLVED; แถวเก่าที่ค้างเป็น ACKNOWLEDGED จะกลับเป็น NEW เมื่อเกิดซ้ำ)
// ถ้าเดิม RESOLVED แล้วเกิดซ้ำ → สร้างแถวใหม่
export const raiseAlert = async (input: RaiseInput): Promise<void> => {
  try {
    const cfg = await getAlertConfig();
    if (!cfg.enabled) return;

    const since = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const existing = await prisma.systemAlert.findFirst({
      where: {
        dedupe_key: input.dedupeKey,
        status: { not: "RESOLVED" },
        last_seen_at: { gte: since },
      },
      orderBy: { last_seen_at: "desc" },
    });

    if (existing) {
      await prisma.systemAlert.update({
        where: { id: existing.id },
        data: {
          count: { increment: 1 },
          last_seen_at: new Date(),
          severity: input.severity,
          detail: input.detail,
          status: "NEW",
          handled_by: null,
          handled_at: null,
        },
      });
      return;
    }

    await prisma.systemAlert.create({
      data: {
        type: input.type,
        severity: input.severity,
        title: input.title,
        dedupe_key: input.dedupeKey,
        detail: input.detail,
      },
    });
  } catch (err) {
    // alert ล้มเหลวต้องไม่ทำให้ request หลักพัง
    console.error("raiseAlert error:", err);
  }
};

// ---------- query ----------
export const listAlerts = async (params: {
  status?: string;
  type?: string;
  severity?: string;
  page: number;
  pageSize: number;
}) => {
  const where: Prisma.SystemAlertWhereInput = {};
  if (params.status && ["NEW", "ACKNOWLEDGED", "RESOLVED"].includes(params.status)) {
    where.status = params.status as "NEW" | "ACKNOWLEDGED" | "RESOLVED";
  }
  if (params.severity && ["INFO", "WARN", "CRITICAL"].includes(params.severity)) {
    where.severity = params.severity as "INFO" | "WARN" | "CRITICAL";
  }
  if (params.type) where.type = params.type;

  const [items, total] = await Promise.all([
    prisma.systemAlert.findMany({
      where,
      orderBy: { last_seen_at: "desc" },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.systemAlert.count({ where }),
  ]);
  return { items, total, page: params.page, pageSize: params.pageSize };
};

export const getAlertSummary = async () => {
  const rows = await prisma.systemAlert.groupBy({
    by: ["severity"],
    where: { status: "NEW" },
    _count: { _all: true },
  });
  const bySeverity = { INFO: 0, WARN: 0, CRITICAL: 0 };
  for (const r of rows) bySeverity[r.severity] = r._count._all;
  return { new_total: bySeverity.INFO + bySeverity.WARN + bySeverity.CRITICAL, by_severity: bySeverity };
};

export const updateAlertStatus = async (
  id: string,
  status: "RESOLVED",
  adminId: string
) =>
  prisma.systemAlert.update({
    where: { id },
    data: { status, handled_by: adminId, handled_at: new Date() },
  });
