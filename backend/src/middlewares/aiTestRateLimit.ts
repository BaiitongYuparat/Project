import { Request, Response, NextFunction } from "express";

// จำกัดการกดทดสอบ prompt กับ AI จริง — 5 ครั้ง/นาที ต่อ admin 1 คน
// (in-memory พอสำหรับ super admin ไม่กี่คน และกันเผลอกดรัวจนเปลืองเครดิต)
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;

const buckets = new Map<string, number[]>();

export const aiTestRateLimit = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const adminId = req.admin?.id;
  if (!adminId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const now = Date.now();
  const recent = (buckets.get(adminId) ?? []).filter(
    (timestamp) => now - timestamp < WINDOW_MS
  );

  if (recent.length >= MAX_REQUESTS) {
    const retryAfter = Math.ceil(
      (WINDOW_MS - (now - recent[0])) / 1000
    );
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({
      error: `ทดสอบบ่อยเกินไป กรุณารออีก ${retryAfter} วินาที`,
    });
  }

  recent.push(now);
  buckets.set(adminId, recent);
  return next();
};
