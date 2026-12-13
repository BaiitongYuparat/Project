import { Router } from "express";
import { upload, handleUploadError } from "../middlewares/upload";
import { verifyBodyImage, confirmBodyImages, getBodyImages } from "../controllers/uploadBody";
import { requireConsent } from "../middlewares/requireConsent";
import { bodyImageRateLimit } from "../middlewares/rateLimit";

const router = Router();
// ตรวจความยินยอมก่อน multer — ไม่ยินยอม = ไฟล์ไม่ถูกเก็บลง S3
router.post("/verify/:angle", requireConsent("photo_analysis"), bodyImageRateLimit, upload.single("image"), handleUploadError, verifyBodyImage);
router.post("/body", requireConsent("photo_analysis"), confirmBodyImages);
router.get("/body/:bodyId", getBodyImages);

export default router;