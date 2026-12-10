// Seed prompt เริ่มต้นของระบบ AI — logic อยู่ที่ ensureDefaultPrompts (ใช้ร่วมกับ backend ตอนรัน)
// upsert by key เพื่อไม่ทับค่าที่ Super Admin แก้ไขแล้ว
import type { PrismaClient } from "@prisma/client";
import { ensureDefaultPrompts } from "../src/services/aiPromptDefaults";

export async function seedAIPrompts(prisma: PrismaClient) {
  await ensureDefaultPrompts(prisma);
}
