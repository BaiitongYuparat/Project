-- ภาพที่รายงานอ้างอิงผ่าน try_on_log_id แล้ว ไม่ใช้ภาพหน้าจอแนบอีก
ALTER TABLE "ai_reports" DROP COLUMN "image_url";
