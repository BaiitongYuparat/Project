import { Router } from "express";

import { getPublicProductsController, getPublicProductByIdController,} from "../controllers/product";
import { getPublicShops } from "../controllers/brand";
import { getPublicModels } from "../controllers/model";

const router = Router();

// ร้านที่อนุมัติแล้ว + มีสินค้า (ตัวกรองร้านค้าหน้า home / AI Stylist)
router.get("/shops", getPublicShops);
// Public Products
router.get("/products", getPublicProductsController);
router.get("/products/:productId", getPublicProductByIdController);
// โมเดลสำหรับหน้า Try-On Studio
router.get("/models", getPublicModels);

export default router;