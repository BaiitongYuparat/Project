// เผยแพร่ค่าเริ่มต้นจาก aiPromptDefaults.ts เป็นเวอร์ชันใหม่ของ prompt ที่มีอยู่แล้วใน DB
// ใช้ตอนแก้ prompt เริ่มต้นในโค้ด (seed ไม่ทับค่าเดิม) — ไม่ลบเวอร์ชันเก่า ย้อนกลับได้จากหน้า Super Admin
//
// Run: npx tsx scripts/publishDefaultPrompt.ts <KEY> ["หมายเหตุ"] [--force]
//   --force = ทับฉบับร่างแม้มีการแก้ไขที่ยังไม่เผยแพร่
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import {
  DEFAULT_AI_PROMPTS,
  DEFAULT_GEMINI_MODEL,
  buildPromptSnapshot,
} from "../src/services/aiPromptDefaults";

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const [key, note] = args.filter((arg) => arg !== "--force");

  const def = DEFAULT_AI_PROMPTS.find((prompt) => prompt.key === key);
  if (!def) {
    throw new Error(
      `ไม่พบ key "${key}" — ใช้ได้: ${DEFAULT_AI_PROMPTS.map((p) => p.key).join(", ")}`
    );
  }

  const row = await prisma.aiPrompt.findUnique({ where: { key } });
  if (!row) {
    throw new Error(`ยังไม่มี "${key}" ใน DB — รัน npx tsx prisma/seed.ts ก่อน`);
  }

  if (row.has_unpublished_changes && !force) {
    throw new Error(
      `"${key}" มีฉบับร่างที่ยังไม่เผยแพร่ (มีคนแก้ค้างไว้) — ยกเลิกเพื่อไม่ทับงาน; ใส่ --force ถ้าต้องการทับ`
    );
  }

  const snapshot = buildPromptSnapshot(def);

  const version = await prisma.$transaction(async (tx) => {
    const latest = await tx.aiPromptVersion.findFirst({
      where: { prompt_id: row.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const nextVersion = (latest?.version ?? 0) + 1;

    await tx.aiPromptVersion.create({
      data: {
        prompt_id: row.id,
        version: nextVersion,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        change_note: note?.trim() || "อัปเดตค่าเริ่มต้นจากระบบ",
      },
    });

    await tx.aiPrompt.update({
      where: { id: row.id },
      data: {
        description: def.description,
        system_prompt: def.system_prompt,
        user_prompt_template: def.user_prompt_template,
        variables: def.variables as unknown as Prisma.InputJsonValue,
        model: def.model ?? DEFAULT_GEMINI_MODEL,
        temperature: def.temperature ?? 0,
        max_output_tokens: def.max_output_tokens ?? 2048,
        response_format: def.response_format ?? "JSON",
        // ฉบับร่างต้องมี schema เดียวกับที่เผยแพร่ ไม่งั้นแก้ผ่านหน้า Super Admin แล้วเผยแพร่จะทำ schema หาย
        response_schema:
          def.response_schema == null
            ? Prisma.DbNull
            : (def.response_schema as Prisma.InputJsonValue),
        status: "PUBLISHED",
        published_version: nextVersion,
        has_unpublished_changes: false,
      },
    });

    return nextVersion;
  });

  console.log(`✅ เผยแพร่ "${key}" เป็น v${version} แล้ว`);
}

main()
  .catch((error) => {
    console.error("❌", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
