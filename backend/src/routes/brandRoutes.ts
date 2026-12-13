import { Router } from "express";
import { getBrands, registerBrand , getBrandById  , checkBrandAccess, getBrandMembers, addBrandMember, removeBrandMember, updateBrandMemberRole, getBrandSettings, updateBrandSettings} from "../controllers/brand";
import { getOwnerTransferRequestStatus, requestOwnerTransfer, cancelOwnerTransfer } from "../controllers/ownerTransfer";
import { uploadEbizRegistration, handleUploadError,uploadProductImages, uploadBrandLogoSingle } from "../middlewares/upload";
import { adminAuthMiddleware } from "../middlewares/adminAuth";
import { requireBrandAccess } from "../middlewares/brandAccess";
import { registerBrandRateLimit } from "../middlewares/rateLimit";
import { createProductController, deleteProductController, deleteProductsController, getProductByIdController, getProductsController, recheckProductImageController, updateProductController } from "../controllers/product";
import { getSizeChartTemplatesController, getProductOptionsController } from "../controllers/productConfig";
import { createBrandSizeChartController, deleteBrandSizeChartController, getBrandSizeChartByIdController, getBrandSizeChartsController, updateBrandSizeChartController } from "../controllers/sizeChart";
import { getShopDashboardController } from "../controllers/shopDashboard";

const router = Router();

// สมัครร้าน: เปิดให้ใครก็ได้กรอก (ไม่ต้อง login) — ระบบจะสร้างบัญชี Admin ให้เมื่อร้านได้รับอนุมัติ
router.post("/register", registerBrandRateLimit, uploadEbizRegistration, handleUploadError, registerBrand);

// Route ฝั่งจัดการร้าน ใช้ session ผู้ดูแล (ตาราง Admin — cookie admin_token)
router.get("/:slug/access", adminAuthMiddleware , checkBrandAccess);

// ตารางไซส์ standard + ชุดตัวเลือกฤดู/โอกาส ของแพลตฟอร์ม (ใช้ตอนเพิ่ม/แก้สินค้า)
router.get("/size-chart-templates", adminAuthMiddleware, getSizeChartTemplatesController);
router.get("/product-options", adminAuthMiddleware, getProductOptionsController);

// ตารางไซส์กลางของร้าน (collection) — สินค้าอ้างอิง
router.use("/:slug/size-charts", adminAuthMiddleware, requireBrandAccess);

router.get("/:slug/size-charts", getBrandSizeChartsController);
router.get("/:slug/size-charts/:id", getBrandSizeChartByIdController);
router.post("/:slug/size-charts", createBrandSizeChartController);
router.put("/:slug/size-charts/:id", updateBrandSizeChartController);
router.delete("/:slug/size-charts/:id", deleteBrandSizeChartController);

// ตรวจสอบสิทธิ์ก่อนเข้าถึง API สินค้าในร้าน
router.use("/:slug/products",adminAuthMiddleware,requireBrandAccess);

// Product Management
router.get("/:slug/products", getProductsController);
router.get("/:slug/products/:id", getProductByIdController);
router.post("/:slug/products",uploadProductImages, handleUploadError, createProductController);
router.put("/:slug/products/:id",uploadProductImages, handleUploadError, updateProductController);
router.delete("/:slug/products/:id", deleteProductController);
// ลบสินค้าหลายรายการพร้อมกัน (checkbox ในตารางสินค้า)
router.post("/:slug/products/bulk-delete", deleteProductsController);
// ส่งรูปที่ FAILED กลับเข้าคิวตรวจคุณภาพใหม่ (cooldown 30 วินาทีฝั่ง service)
router.post("/:slug/products/:productId/images/:imageId/recheck", recheckProductImageController);
//BrandMember Management

router.use("/:slug/members",adminAuthMiddleware,requireBrandAccess);

// ต้องอยู่ก่อน /:slug/members/:memberId ไม่งั้น "owner-transfer" จะถูกจับเป็น memberId
router.delete("/:slug/members/owner-transfer",cancelOwnerTransfer);
router.get("/:slug/members",getBrandMembers);
router.post("/:slug/members",addBrandMember);
router.patch("/:slug/members/:memberId/role",updateBrandMemberRole);
router.delete("/:slug/members/:memberId",removeBrandMember);

// คำขอเปลี่ยน OWNER — OWNER ยื่นแจ้ง Super Admin (ดูสถานะ / ยื่นคำขอ)
router.get("/:slug/members/owner-transfer",getOwnerTransferRequestStatus);
router.post("/:slug/members/owner-transfer",requestOwnerTransfer);

// Dashboard ของร้าน — สถิติ Virtual Try-On เฉพาะร้านตัวเอง
router.get(
  "/:slug/dashboard",
  adminAuthMiddleware,
  requireBrandAccess,
  getShopDashboardController
);

// Store Settings — ดู/แก้ข้อมูลร้าน (ชื่อ, โลโก้, รายละเอียด, social ฯลฯ)
// วางไว้ท้ายสุดเพื่อไม่ให้ /:slug กลืน /register, /size-chart-templates, /product-options
router.get("/:slug", adminAuthMiddleware, requireBrandAccess, getBrandSettings);
router.patch(
  "/:slug",
  adminAuthMiddleware,
  requireBrandAccess,
  uploadBrandLogoSingle,
  handleUploadError,
  updateBrandSettings
);

export default router;
