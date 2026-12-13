import { Router } from "express";
import { getBodyType, analyzeAndSaveBodyType } from "../controllers/bodytype";
import { requireConsent } from "../middlewares/requireConsent";
import { bodyTypeRateLimit } from "../middlewares/rateLimit";

const router = Router();

router.get("/", getBodyType);
router.post("/analyze", requireConsent("body_data"), bodyTypeRateLimit, analyzeAndSaveBodyType);

export default router;