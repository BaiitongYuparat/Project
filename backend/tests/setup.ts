// โหลดก่อนทุกไฟล์เทสต์ — mock ทุกอย่างที่ออกไปนอกเครื่อง (DB, S3, Gemini, fal, Google, อีเมล)
import { vi, beforeEach } from "vitest";
import { mockDeep, mockReset } from "vitest-mock-extended";
import type { PrismaClient } from "@prisma/client";

// ---------- Prisma (ทุก model / method เป็น vi.fn) ----------
vi.mock("../lib/prisma", () => ({ prisma: mockDeep<PrismaClient>() }));

// ---------- Gemini ----------
vi.mock("../lib/gemini", () => ({
  isGeminiEnabled: true,
  GEMINI_MODEL: "gemini-test",
  ai: { models: { generateContent: vi.fn() } },
}));

// ---------- fal.ai ----------
vi.mock("@fal-ai/client", () => ({
  fal: { config: vi.fn(), subscribe: vi.fn(), storage: { upload: vi.fn() } },
}));

// ---------- Google OAuth ----------
vi.mock("google-auth-library", () => {
  class OAuth2Client {}
  (OAuth2Client.prototype as any).verifyIdToken = vi.fn();
  return { OAuth2Client };
});

// ---------- อีเมล ----------
vi.mock("../src/services/emailService", () => ({
  sendAppealDecisionEmail: vi.fn().mockResolvedValue(undefined),
  sendBrandApprovedEmail: vi.fn().mockResolvedValue(undefined),
}));

// ---------- S3 ----------
vi.mock("@aws-sdk/client-s3", async (importActual) => {
  const actual = await importActual<typeof import("@aws-sdk/client-s3")>();
  class S3Client {
    send = vi.fn(async (..._args: any[]): Promise<any> => ({}));
  }
  return { ...actual, S3Client };
});

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: vi.fn(async (_client: unknown, command: { input: { Key: string } }) =>
    `https://signed.test/${command.input.Key}`
  ),
}));

// multer-s3 → storage ปลอมที่อ่านไฟล์ทิ้งแล้วคืน key/location (ยังเรียก key() จริง เพื่อทดสอบ logic ตั้งชื่อไฟล์)
vi.mock("multer-s3", () => {
  const factory = (opts: any) => ({
    _handleFile(req: any, file: any, cb: any) {
      opts.key(req, file, (err: Error | null, key: string) => {
        if (err) {
          file.stream.resume();
          return cb(err);
        }
        let size = 0;
        file.stream.on("data", (c: Buffer) => (size += c.length));
        file.stream.on("end", () =>
          cb(null, { key, location: `https://s3.test/${key}`, bucket: "test-bucket", size })
        );
      });
    },
    _removeFile(_req: any, _file: any, cb: any) {
      cb(null);
    },
  });
  (factory as any).AUTO_CONTENT_TYPE = vi.fn();
  return { default: factory };
});

// ห้ามยิง network จริง (เช่น BFL ใช้ fetch) — เทสต์ไหนต้องการให้ stub เอง
const blockedFetch = vi.fn(async (url: unknown) => {
  throw new Error(`Network disabled in tests: ${String(url)}`);
});
vi.stubGlobal("fetch", blockedFetch);

beforeEach(async () => {
  // เงียบ log ของ error path ที่ตั้งใจทดสอบ
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});

  const { prisma } = await import("../lib/prisma");
  mockReset(prisma as any);
  // $transaction รองรับทั้งแบบ array และ callback
  (prisma.$transaction as any).mockImplementation(async (arg: any) =>
    typeof arg === "function" ? arg(prisma) : Promise.all(arg)
  );
  // pg_try_advisory_xact_lock ตอนจองโควตาลองชุด → ได้ lock เสมอ (เทสต์ที่ต้องการค่าอื่น mock ทับ)
  (prisma.$queryRaw as any).mockResolvedValue([{ locked: true }]);
  vi.stubGlobal("fetch", blockedFetch);

  // ล้าง cache ในหน่วยความจำ ไม่ให้ผลของเทสต์หนึ่งรั่วไปอีกเทสต์
  const cache = await import("../src/utils/accessCache");
  cache.invalidateAdminAccess();
  cache.invalidateBrandAccess();
  const runtime = await import("../src/services/aiPromptRuntime");
  runtime.invalidatePromptCache();
});
