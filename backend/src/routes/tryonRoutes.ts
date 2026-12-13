import express from "express";
import { startTryOn, getTryOn, listTryOns, downloadTryOn, getTryOnQuota, listReportableTryOns } from "../controllers/tryon";
import { listSavedLooks, saveLook, unsaveLook } from "../controllers/tryonLooks";

const router = express.Router();

router.get("/", listTryOns);
router.get("/quota", getTryOnQuota);
router.get("/reportable", listReportableTryOns);
router.post("/", startTryOn);
// ลุคที่บันทึกไว้ — ต้องอยู่ก่อน "/:id"
router.get("/looks", listSavedLooks);
router.put("/:id/look", saveLook);
router.delete("/:id/look", unsaveLook);
router.get("/:id/download", downloadTryOn);
router.get("/:id", getTryOn);

export default router;
