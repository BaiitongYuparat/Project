import express from "express";
import { startTryOn, getTryOn, listTryOns, downloadTryOn, getTryOnQuota, listReportableTryOns } from "../controllers/tryon";

const router = express.Router();

router.get("/", listTryOns);
router.get("/quota", getTryOnQuota);
router.get("/reportable", listReportableTryOns);
router.post("/", startTryOn);
router.get("/:id/download", downloadTryOn);
router.get("/:id", getTryOn);

export default router;
