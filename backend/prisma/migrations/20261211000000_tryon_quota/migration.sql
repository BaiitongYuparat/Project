-- โควตา gen รูปต่อวัน: override รายบัญชี + คืนโควตาเมื่ออนุมัติรายงาน AI
ALTER TABLE "User" ADD COLUMN "tryon_unlimited" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "daily_limit_override" INTEGER;

ALTER TABLE "try_on_logs" ADD COLUMN "refunded_at" TIMESTAMP(6);

ALTER TABLE "ai_reports" ADD COLUMN "try_on_log_id" TEXT;
CREATE INDEX "ai_reports_try_on_log_id_idx" ON "ai_reports"("try_on_log_id");
ALTER TABLE "ai_reports" ADD CONSTRAINT "ai_reports_try_on_log_id_fkey" FOREIGN KEY ("try_on_log_id") REFERENCES "try_on_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
