import { Router } from "express";
import multer from "multer";

import { createAiReport } from "../controllers/aiReport";
import { handleUploadError } from "../middlewares/upload";

const router = Router();

// shopper รายงานปัญหาการใช้ AI — client ส่งเป็น multipart/form-data แต่ไม่รับไฟล์แนบ
router.post("/", multer().none(), handleUploadError, createAiReport);

export default router;
