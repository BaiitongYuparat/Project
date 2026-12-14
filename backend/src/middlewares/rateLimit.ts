import { Request, Response, NextFunction } from "express";

// จำกัดความถี่แบบ in-memory ต่อ instance (backend รันตัวเดียว — ถ้าขยายหลายตัวต้องย้ายไป Redis)
// ใช้กับ endpoint ที่มีค่าใช้จ่าย (เรียก AI / เก็บไฟล์ลง S3) ต้องวางก่อน multer เพื่อไม่ให้ไฟล์ขึ้น S3

type Window = { windowMs: number; max: number };

type RateLimitOptions = {
  /** ต้องผ่านทุกช่วงเวลา เช่น ต่อนาที + ต่อชั่วโมง */
  windows: Window[];
  /** นับแยกตามอะไร — คืน user id หรือ IP */
  keyOf: (req: Request) => string;
  message: (waitText: string) => string;
};

export const byUser = (req: Request) => req.user!.id;
export const byIp = (req: Request) => req.ip ?? req.socket?.remoteAddress ?? "unknown";

const waitText = (seconds: number) =>
  seconds < 60 ? `${seconds} วินาที` : `${Math.ceil(seconds / 60)} นาที`;

const PRUNE_INTERVAL_MS = 5 * 60_000;

export const rateLimit = ({ windows, keyOf, message }: RateLimitOptions) => {
  const buckets = new Map<string, number[]>();
  const longestMs = Math.max(...windows.map((w) => w.windowMs));

  // ล้าง key ที่ไม่ได้ใช้แล้ว กัน memory โต
  setInterval(() => {
    const now = Date.now();
    for (const [key, hits] of buckets) {
      if (now - hits[hits.length - 1] >= longestMs) buckets.delete(key);
    }
  }, PRUNE_INTERVAL_MS).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = keyOf(req);
    const now = Date.now();
    const hits = (buckets.get(key) ?? []).filter((t) => now - t < longestMs);

    let waitMs = 0;
    for (const { windowMs, max } of windows) {
      const recent = hits.filter((t) => now - t < windowMs);
      if (recent.length >= max) {
        waitMs = Math.max(waitMs, windowMs - (now - recent[recent.length - max]));
      }
    }

    if (waitMs > 0) {
      const retryAfter = Math.ceil(waitMs / 1000);
      const text = message(waitText(retryAfter));
      res.setHeader("Retry-After", String(retryAfter));
      // หน้าจอแต่ละหน้าอ่านข้อความคนละ field (message / error / reason) → ส่งให้ครบ
      return res.status(429).json({ message: text, error: text, reason: text });
    }

    hits.push(now);
    buckets.set(key, hits);
    return next();
  };
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** AI ตรวจรูปร่างกาย — 1 ชุดมี 4 มุม เผื่อถ่ายใหม่หลายรอบ */
export const bodyImageRateLimit = rateLimit({
  windows: [{ windowMs: MINUTE, max: 12 }, { windowMs: HOUR, max: 60 }],
  keyOf: byUser,
  message: (wait) => `ตรวจรูปบ่อยเกินไป กรุณารออีก ${wait}`,
});

/** AI วิเคราะห์รูปร่าง */
export const bodyTypeRateLimit = rateLimit({
  windows: [{ windowMs: MINUTE, max: 5 }, { windowMs: HOUR, max: 20 }],
  keyOf: byUser,
  message: (wait) => `วิเคราะห์รูปร่างบ่อยเกินไป กรุณารออีก ${wait}`,
});

/** สมัครร้าน — ไม่ต้อง login จึงนับต่อ IP (นับครั้งที่กรอกผิดด้วย) */
export const registerBrandRateLimit = rateLimit({
  windows: [{ windowMs: HOUR, max: 20 }],
  keyOf: byIp,
  message: (wait) => `ส่งใบสมัครบ่อยเกินไป กรุณารออีก ${wait}`,
});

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
  }, PRUNE_INTERVAL_MS).unref();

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

interface UserRateLimitOptions {
  /** จำนวนครั้งสูงสุดในช่วงเวลา */
  max: number;
  windowMs: number;
  /** ใครเป็นเจ้าของโควตา (เช่น id ผู้ใช้/แอดมิน) — undefined = ยังไม่ login */
  key: (req: Request) => string | undefined;
  /** body ที่ตอบกลับตอนเกินโควตา */
  tooMany: (retryAfterSeconds: number) => Record<string, string | number>;
}

/** middleware จำกัดจำนวนครั้งต่อผู้ใช้ — นับทุกคำขอที่ผ่าน route */
export const createRateLimit = ({ max, windowMs, key, tooMany }: UserRateLimitOptions) => {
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
