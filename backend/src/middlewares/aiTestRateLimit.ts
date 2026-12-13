import { createRateLimit } from "./rateLimit";

// จำกัดการกดทดสอบ prompt กับ AI จริง — 5 ครั้ง/นาที ต่อ admin 1 คน
// (in-memory พอสำหรับ super admin ไม่กี่คน และกันเผลอกดรัวจนเปลืองเครดิต)
export const aiTestRateLimit = createRateLimit({
  max: 5,
  windowMs: 60_000,
  key: (req) => req.admin?.id,
  tooMany: (retryAfter) => ({ error: `ทดสอบบ่อยเกินไป กรุณารออีก ${retryAfter} วินาที` }),
});
