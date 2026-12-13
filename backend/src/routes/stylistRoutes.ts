import { Router } from "express";
import { getStylistLooksController, getStylistProductsController } from "../controllers/stylist";
import { requireConsent } from "../middlewares/requireConsent";
import { stylistRateLimit } from "../middlewares/rateLimit";

const router = Router();

router.post("/looks", requireConsent("body_data"), stylistRateLimit, getStylistLooksController);
// ไม่เรียก AI — ไม่ต้องจำกัดจำนวนครั้ง
router.get("/products", getStylistProductsController);

export default router;
