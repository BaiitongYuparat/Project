import { prisma } from "../../../lib/prisma";
import type { Prisma } from "@prisma/client";
import type { TryOnConfig } from "./config";

// โควตา gen รูปต่อวัน — รีเซ็ตเที่ยงคืนเวลาไทย (UTC+7 ไม่มี DST)
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const getDayWindow = (now = new Date()) => {
  const localMs = now.getTime() + BANGKOK_OFFSET_MS;
  const startMs = Math.floor(localMs / DAY_MS) * DAY_MS - BANGKOK_OFFSET_MS;
  return { start: new Date(startMs), resetsAt: new Date(startMs + DAY_MS) };
};

export type QuotaStatus = {
  unlimited: boolean;
  limit: number | null; // null = ไม่จำกัด
  used: number;
  remaining: number | null;
  resets_at: string;
  source: "disabled" | "unlimited" | "override" | "default";
};

// ลำดับการตัดสิน: ปิด limit ทั้งระบบ → บัญชี unlimited → override รายบัญชี → ค่ากลาง
export const resolveLimit = (
  config: Pick<TryOnConfig, "limit_enabled" | "daily_limit">,
  user: { tryon_unlimited: boolean; daily_limit_override: number | null },
): { limit: number | null; source: QuotaStatus["source"] } => {
  if (!config.limit_enabled) return { limit: null, source: "disabled" };
  if (user.tryon_unlimited === true) return { limit: null, source: "unlimited" };
  if (typeof user.daily_limit_override === "number") return { limit: user.daily_limit_override, source: "override" };
  return { limit: config.daily_limit, source: "default" };
};

// เงื่อนไขงานที่ gen จริงและยังนับโควตา — ไม่นับ cache และภาพที่คืนโควตาแล้ว
export const countedLogWhere = (start: Date) => ({
  created_at: { gte: start },
  refunded_at: null,
  OR: [{ provider: null }, { provider: { not: "cache" } }],
});

// นับเฉพาะงานที่ gen จริง (SUCCESS/PENDING) — ไม่นับ cache, FAILED และภาพที่คืนโควตาแล้ว
// db = ส่ง transaction client มาได้ เมื่อต้องนับแล้วจองโควตาในขั้นตอนเดียว
export const countUsedToday = (userId: string, start: Date, db: Prisma.TransactionClient = prisma) =>
  db.tryOnLog.count({
    where: {
      user_id: userId,
      status: { in: ["SUCCESS", "PENDING"] },
      ...countedLogWhere(start),
    },
  });

export const getQuotaStatus = async (userId: string, config: TryOnConfig): Promise<QuotaStatus> => {
  const { start, resetsAt } = getDayWindow();
  const [user, used] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { tryon_unlimited: true, daily_limit_override: true },
    }),
    countUsedToday(userId, start),
  ]);
  const { limit, source } = resolveLimit(config, user ?? { tryon_unlimited: false, daily_limit_override: null });
  return {
    unlimited: limit === null,
    limit,
    used,
    remaining: limit === null ? null : Math.max(0, limit - used),
    resets_at: resetsAt.toISOString(),
    source,
  };
};
