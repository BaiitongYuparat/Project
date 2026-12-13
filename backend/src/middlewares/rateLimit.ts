import { Request, Response, NextFunction } from "express";

const CLEANUP_INTERVAL_MS = 5 * 60_000;

/**
 * ตัวนับแบบ sliding window เก็บในหน่วยความจำ (รีสตาร์ท server แล้วนับใหม่)
 * check → ต้องรออีกกี่วินาที (null = ยังไม่เกิน) / hit → นับเพิ่ม 1 ครั้ง
 */
export const createRateCounter = ({ max, windowMs }: { max: number; windowMs: number }) => {
  const buckets = new Map<string, number[]>();

  const recentOf = (id: string, now: number) =>
    (buckets.get(id) ?? []).filter((timestamp) => now - timestamp < windowMs);

  // ล้างผู้ใช้ที่ไม่มีการนับเหลือในช่วงเวลา — กันหน่วยความจำโต
  setInterval(() => {
    const now = Date.now();
    for (const [id] of buckets) {
      const recent = recentOf(id, now);
      if (recent.length === 0) buckets.delete(id);
      else buckets.set(id, recent);
    }
  }, CLEANUP_INTERVAL_MS).unref();

  return {
    check(id: string): number | null {
      const now = Date.now();
      const recent = recentOf(id, now);
      if (recent.length < max) return null;
      return Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
    },
    hit(id: string) {
      const now = Date.now();
      buckets.set(id, [...recentOf(id, now), now]);
    },
    /** ยกเลิกการนับล่าสุด 1 ครั้ง (เช่น งานล้มเหลวจึงคืนโควตา) */
    undo(id: string) {
      const recent = recentOf(id, Date.now());
      recent.pop();
      buckets.set(id, recent);
    },
  };
};

/**
 * โควตาหลายชั้น (เช่น 5/นาที + 30/ชม.) — ใช้กับของที่เสียเงินจริง (เช่นเรียก AI)
 * - check(id): วินาทีที่ต้องรอถ้าชั้นใดเต็ม / null = ยังใช้ได้ (ยังไม่นับ)
 * - hit(id, times): นับเพิ่มทุกชั้น
 * แยก check กับ hit เพื่อตรวจหลายโควตาให้ผ่านครบก่อน แล้วค่อยนับ (ไม่เสียโควตาหนึ่งเพราะอีกโควตาเต็ม)
 */
export const createUserQuota = (limits: { max: number; windowMs: number }[]) => {
  const counters = limits.map(createRateCounter);
  return {
    check(id: string): number | null {
      const waits = counters.map((counter) => counter.check(id)).filter((s): s is number => s !== null);
      return waits.length > 0 ? Math.max(...waits) : null;
    },
    hit(id: string, times = 1) {
      for (let i = 0; i < times; i++) counters.forEach((counter) => counter.hit(id));
    },
    undo(id: string, times = 1) {
      for (let i = 0; i < times; i++) counters.forEach((counter) => counter.undo(id));
    },
  };
};

export type UserQuota = ReturnType<typeof createUserQuota>;

interface RateLimitOptions {
  /** จำนวนครั้งสูงสุดในช่วงเวลา */
  max: number;
  windowMs: number;
  /** ใครเป็นเจ้าของโควตา (เช่น id ผู้ใช้/แอดมิน) — undefined = ยังไม่ login */
  key: (req: Request) => string | undefined;
  /** body ที่ตอบกลับตอนเกินโควตา */
  tooMany: (retryAfterSeconds: number) => Record<string, string | number>;
}

/** middleware จำกัดจำนวนครั้งต่อผู้ใช้ — นับทุกคำขอที่ผ่าน route */
export const createRateLimit = ({ max, windowMs, key, tooMany }: RateLimitOptions) => {
  const counter = createRateCounter({ max, windowMs });

  return (req: Request, res: Response, next: NextFunction) => {
    const id = key(req);
    if (!id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const retryAfter = counter.check(id);
    if (retryAfter !== null) {
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json(tooMany(retryAfter));
    }

    counter.hit(id);
    return next();
  };
};
