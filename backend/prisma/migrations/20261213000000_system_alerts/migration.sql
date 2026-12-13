-- แจ้งเตือนระบบสำหรับ Super Admin
CREATE TYPE "AlertSeverity" AS ENUM ('INFO', 'WARN', 'CRITICAL');
CREATE TYPE "AlertStatus" AS ENUM ('NEW', 'ACKNOWLEDGED', 'RESOLVED');

CREATE TABLE "system_alerts" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL DEFAULT 'WARN',
    "title" TEXT NOT NULL,
    "detail" JSONB,
    "dedupe_key" TEXT NOT NULL,
    "status" "AlertStatus" NOT NULL DEFAULT 'NEW',
    "count" INTEGER NOT NULL DEFAULT 1,
    "first_seen_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handled_by" TEXT,
    "handled_at" TIMESTAMP(6),

    CONSTRAINT "system_alerts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "system_alerts_status_last_seen_at_idx" ON "system_alerts"("status", "last_seen_at");
CREATE INDEX "system_alerts_type_idx" ON "system_alerts"("type");
CREATE INDEX "system_alerts_dedupe_key_status_idx" ON "system_alerts"("dedupe_key", "status");
