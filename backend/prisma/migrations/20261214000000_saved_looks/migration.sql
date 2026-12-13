-- AlterTable: ลุคที่ผู้ใช้บันทึกจากหน้า Visual Try-On
ALTER TABLE "try_on_logs" ADD COLUMN "look_name" TEXT,
ADD COLUMN "saved_at" TIMESTAMP(6);

-- CreateTable: ลุคที่กดถูกใจจาก AI Stylist
CREATE TABLE "stylist_liked_looks" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "occasion" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "product_ids" TEXT[],
    "look_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stylist_liked_looks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "try_on_logs_user_id_saved_at_idx" ON "try_on_logs"("user_id", "saved_at");

-- CreateIndex
CREATE INDEX "stylist_liked_looks_user_id_created_at_idx" ON "stylist_liked_looks"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "stylist_liked_looks_user_id_look_key_key" ON "stylist_liked_looks"("user_id", "look_key");

-- AddForeignKey
ALTER TABLE "stylist_liked_looks" ADD CONSTRAINT "stylist_liked_looks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
