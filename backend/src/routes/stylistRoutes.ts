import { Router, Request, Response, NextFunction } from "express";
import { getStylistLooksController, getStylistProductsController } from "../controllers/stylist";
import { requireConsent } from "../middlewares/requireConsent";

const router = Router();

// จำกัด 10 ครั้ง/นาที ต่อผู้ใช้ — กันกด "สุ่มใหม่" รัวจนเปลืองเครดิต AI
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;
const buckets = new Map<string, number[]>();

const stylistRateLimit = (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user!.id;
  const now = Date.now();
  const recent = (buckets.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);

  if (recent.length >= MAX_REQUESTS) {
    const retryAfter = Math.ceil((WINDOW_MS - (now - recent[0])) / 1000);
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({ message: `ขอลุคบ่อยเกินไป กรุณารออีก ${retryAfter} วินาที` });
  }

  recent.push(now);
  buckets.set(userId, recent);
  return next();
};

router.post("/looks", requireConsent("body_data"), stylistRateLimit, getStylistLooksController);
// ไม่เรียก AI — ไม่ต้องจำกัดจำนวนครั้ง
router.get("/products", getStylistProductsController);

export default router;
