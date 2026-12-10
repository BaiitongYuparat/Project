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
