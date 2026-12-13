import { Router } from "express";
import {
  getBrands,
  getBrandById,
  deleteBrand,
  updateBrandStatus,
   getAllBrandMembers
} from "../controllers/brand";
import { adminAuthMiddleware } from "../middlewares/adminAuth";
import { requireSuperAdmin } from "../middlewares/requireSuperAdmin";
import { getModels, createModel, updateModel, updateModelStatus, deleteModel } from "../controllers/model";
import { uploadModelImages, handleUploadError } from "../middlewares/upload";
import {
  getAdminProductsController,
  getAdminProductStatsController,
} from "../controllers/product";
import { deleteUser , updateUserStatus , getUsers , updateUserTryOnQuota } from "../controllers/user";
import { getTryOnConfigAdmin, updateTryOnConfigAdmin } from "../controllers/tryon";
import { getAppeals, decideAppeal } from "../controllers/appeal";
import { getAiReports, updateAiReportStatus } from "../controllers/aiReport";
import {
  getAlerts,
  getAlertsSummary,
  patchAlertStatus,
  getAlertConfigAdmin,
  updateAlertConfigAdmin,
} from "../controllers/alert";
import {
  getOwnerTransferRequests,
  decideOwnerTransferRequest,
} from "../controllers/ownerTransfer";
import { getDashboard } from "../controllers/dashboard";
import {
  getPromptsController,
  getPromptController,
  savePromptDraftController,
  discardPromptDraftController,
  publishPromptController,
  getPromptVersionsController,
  restorePromptVersionController,
  activatePromptVersionController,
  testPromptController,
} from "../controllers/aiPrompt";
import { aiTestRateLimit } from "../middlewares/aiTestRateLimit";
import {
  aiPromptUpload,
  handleAiPromptUploadError,
} from "../middlewares/aiPromptUpload";
const router = Router();

// ทุก Route ต้องเป็น Super Admin (session ฝั่ง Admin — cookie admin_token)
router.use(adminAuthMiddleware, requireSuperAdmin);

// Dashboard (ภาพรวมแพลตฟอร์ม)
router.get("/dashboard", getDashboard);

// Brand Management
router.get("/brands", getBrands);
router.get("/brands/members", getAllBrandMembers);
router.get("/brands/:id", getBrandById);
router.put("/brands/:id/status", updateBrandStatus);
router.delete("/brands/:id", deleteBrand);

// AI config (try-on provider / prompt)
router.get("/ai-config/tryon", getTryOnConfigAdmin);
router.put("/ai-config/tryon", updateTryOnConfigAdmin);

// Model Management
router.get("/models", getModels);
router.post("/models", uploadModelImages, handleUploadError, createModel);
router.put("/models/:id", uploadModelImages, handleUploadError, updateModel);
router.put("/models/:id/status", updateModelStatus);
router.delete("/models/:id", deleteModel);
router.get("/products/stats", getAdminProductStatsController); // ต้องมาก่อน /products/:id ถ้าเพิ่มทีหลัง
router.get("/products", getAdminProductsController);

// User Management (shopper)
router.get("/users", getUsers);
router.delete("/users/:id", deleteUser);
router.put("/users/:id/status", updateUserStatus);
router.patch("/users/:id/tryon-quota", updateUserTryOnQuota);

// Appeals (คำร้องขอปลดระงับบัญชี shopper)
router.get("/appeals", getAppeals);
router.post("/appeals/:id/decision", decideAppeal);

// AI Reports (รายงานปัญหาการใช้ AI จาก shopper)
router.get("/ai-reports", getAiReports);
router.put("/ai-reports/:id/status", updateAiReportStatus);

// System Alerts (แจ้งเตือนยิง API รัว / AI ผิดปกติ ฯลฯ) — summary ต้องอยู่ก่อน /:id
router.get("/alerts/summary", getAlertsSummary);
router.get("/alerts/config", getAlertConfigAdmin);
router.put("/alerts/config", updateAlertConfigAdmin);
router.get("/alerts", getAlerts);
router.patch("/alerts/:id", patchAlertStatus);

// Owner Transfer Requests (คำขอเปลี่ยน OWNER ของร้าน)
router.get("/owner-transfer-requests", getOwnerTransferRequests);
router.post("/owner-transfer-requests/:id/decision", decideOwnerTransferRequest);

// AI Prompt Management (Super Admin แก้ prompt ของฟีเจอร์ AI)
router.get("/ai-prompts", getPromptsController);
router.get("/ai-prompts/:id", getPromptController);
router.put("/ai-prompts/:id/draft", savePromptDraftController);
router.delete("/ai-prompts/:id/draft", discardPromptDraftController);
router.post("/ai-prompts/:id/publish", publishPromptController);
router.get("/ai-prompts/:id/versions", getPromptVersionsController);
router.post(
  "/ai-prompts/:id/versions/:versionId/restore",
  restorePromptVersionController
);
router.post(
  "/ai-prompts/:id/versions/:versionId/activate",
  activatePromptVersionController
);
router.post(
  "/ai-prompts/:id/test",
  aiTestRateLimit,
  aiPromptUpload.any(),
  handleAiPromptUploadError,
  testPromptController
);



export default router;
