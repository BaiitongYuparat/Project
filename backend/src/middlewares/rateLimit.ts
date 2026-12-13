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

/** AI จัดลุค — กันกด "สุ่มใหม่" รัวจนเปลืองเครดิต */
export const stylistRateLimit = rateLimit({
  windows: [{ windowMs: MINUTE, max: 10 }],
  keyOf: byUser,
  message: (wait) => `ขอลุคบ่อยเกินไป กรุณารออีก ${wait}`,
});

/** สมัครร้าน — ไม่ต้อง login จึงนับต่อ IP (นับครั้งที่กรอกผิดด้วย) */
export const registerBrandRateLimit = rateLimit({
  windows: [{ windowMs: HOUR, max: 20 }],
  keyOf: byIp,
  message: (wait) => `ส่งใบสมัครบ่อยเกินไป กรุณารออีก ${wait}`,
});
