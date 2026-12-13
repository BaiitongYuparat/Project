import multer from "multer";
import { Request, Response, NextFunction } from "express";

// อัปโหลดรูปชั่วคราวสำหรับ test playground เท่านั้น — เก็บใน memory ไม่เขียนลง S3/ดิสก์
export const aiPromptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
      return;
    }
    cb(new Error("แนบได้เฉพาะไฟล์รูปภาพเท่านั้น"));
  },
});

export const handleAiPromptUploadError = (
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!err) return next();

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "ไฟล์รูปต้องมีขนาดไม่เกิน 5MB"
        : err.code === "LIMIT_FILE_COUNT"
          ? "แนบรูปได้สูงสุด 3 ไฟล์"
          : "อัปโหลดรูปไม่สำเร็จ";
    return res.status(400).json({ error: message });
  }

  return res.status(400).json({
    error: err instanceof Error ? err.message : "อัปโหลดรูปไม่สำเร็จ",
  });
};

// ค้นหาด้วยรูป (หน้า home) — รูปเดียว เก็บใน memory ไม่เขียนลง S3 / ดิสก์
const IMAGE_SEARCH_TYPES = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_SEARCH_MAX_MB = 10;

const imageSearchMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IMAGE_SEARCH_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_SEARCH_TYPES.includes(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error("รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP"));
  },
}).single("image");

/** รับรูปค้นหา + แปลง error ของ multer เป็น { message } ภาษาไทย */
export const imageSearchUpload = (req: Request, res: Response, next: NextFunction) =>
  imageSearchMulter(req, res, (err: unknown) => {
    if (!err) return next();
    const message =
      err instanceof multer.MulterError
        ? err.code === "LIMIT_FILE_SIZE"
          ? `ไฟล์รูปต้องมีขนาดไม่เกิน ${IMAGE_SEARCH_MAX_MB} MB`
          : "อัปโหลดได้ครั้งละ 1 รูป"
        : err instanceof Error
          ? err.message
          : "อัปโหลดรูปไม่สำเร็จ";
    return res.status(400).json({ message });
  });
