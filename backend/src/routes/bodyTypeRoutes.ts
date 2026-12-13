import { Router } from "express";
import { getBodyType, analyzeAndSaveBodyType } from "../controllers/bodytype";
import { requireConsent } from "../middlewares/requireConsent";

const router = Router();

router.get("/", getBodyType);
router.post("/analyze", requireConsent("body_data"), analyzeAndSaveBodyType);

export default router;