import { Router } from "express";
import {
  getStylistLooksController,
  getStylistProductsController,
  imageSearchController,
  likeLookController,
  listLikedLooksController,
  unlikeLookController,
} from "../controllers/stylist";
import { imageSearchUpload } from "../middlewares/aiPromptUpload";
import { requireConsent } from "../middlewares/requireConsent";
import { createRateLimit } from "../middlewares/rateLimit";

const router = Router();

// ตัวจำกัดหลวมๆ กันบอทยิงรัว — โควตาเรียก AI จริง (5/นาที, 30/ชม.) อยู่ใน mixAndMatchService
// ครั้งที่ได้ลุคจาก cache ไม่เสียเครดิต AI จึงไม่นับในโควตานั้น
const stylistRateLimit = createRateLimit({
  max: 60,
  windowMs: 60_000,
  key: (req) => req.user?.id,
  tooMany: (retryAfter) => ({
    message: `ขอลุคบ่อยเกินไป กรุณารออีก ${retryAfter} วินาที`,
    retry_after: retryAfter,
  }),
});

router.post("/looks", requireConsent("body_data"), stylistRateLimit, getStylistLooksController);
// ไม่เรียก AI — ไม่ต้องจำกัดจำนวนครั้ง
router.get("/products", getStylistProductsController);
// ค้นหาด้วยรูปหน้า home — โควตา AI (5/นาที, 30/ชม.) อยู่ใน imageSearchService
router.post("/image-search", stylistRateLimit, imageSearchUpload, imageSearchController);

// ลุคที่กดถูกใจ (เก็บใน DB — เห็นได้ทุกเครื่อง)
router.get("/liked-looks", listLikedLooksController);
router.post("/liked-looks", likeLookController);
router.delete("/liked-looks/:id", unlikeLookController);

export default router;
