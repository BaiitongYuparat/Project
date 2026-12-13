// เพดาน AI รวมทั้งเว็บ + ย่อรูปก่อนส่ง AI
// แยกไฟล์ เพราะเพดานรวมเป็นตัวนับเดียวของทั้ง module (ไม่ให้กระทบเทสต์อื่น)
import { describe, it, expect, vi, afterEach } from "vitest";
import sharp from "sharp";
import { createUserQuota } from "../../src/middlewares/rateLimit";
import { consumeAiQuota, GLOBAL_AI_LIMITS, StylistRateLimitError } from "../../src/services/mixAndMatchService";
import { AI_IMAGE_MAX_SIDE, shrinkForAi } from "../../src/utils/imageUtils";

const GLOBAL_MAX = GLOBAL_AI_LIMITS[0].max;

afterEach(() => {
  vi.useRealTimers();
});

describe("เพดาน AI รวมทั้งเว็บ", () => {
  it("เต็มแล้ว → 429 'ระบบมีผู้ใช้งานมาก' แม้ผู้ใช้ยังไม่เกินโควตาตัวเอง และไม่เสียโควตาของผู้ใช้", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const users = createUserQuota([{ max: 5, windowMs: 60_000 }]);
    for (let i = 0; i < GLOBAL_MAX; i++) consumeAiQuota(users, `u${i}`);

    let error: unknown;
    try {
      consumeAiQuota(users, "late-user");
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(StylistRateLimitError);
    expect((error as StylistRateLimitError).message).toContain("ระบบมีผู้ใช้งานมาก");
    expect(users.check("late-user")).toBeNull();

    // ครบ 1 นาที → ใช้ได้อีก
    vi.setSystemTime(Date.now() + 61_000);
    expect(() => consumeAiQuota(users, "late-user")).not.toThrow();
  });

  it("คนที่เกินโควตาตัวเองไม่ถูกนับเข้าเพดานรวม", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 10 * 60_000);
    const users = createUserQuota([{ max: 1, windowMs: 60_000 }]);
    consumeAiQuota(users, "spammer");
    for (let i = 0; i < 100; i++) {
      expect(() => consumeAiQuota(users, "spammer")).toThrow(/บ่อยเกินไป/);
    }
    // เพดานรวมใช้ไป 1 → คนอื่นยังใช้ได้อีก GLOBAL_MAX - 1 ครั้ง
    for (let i = 0; i < GLOBAL_MAX - 1; i++) consumeAiQuota(users, `other${i}`);
    expect(() => consumeAiQuota(users, "one-more")).toThrow(/ระบบมีผู้ใช้งานมาก/);
  });

  it("งานที่เรียก AI หลายครั้ง (calls) นับเข้าเพดานรวมตามจำนวนครั้ง", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 20 * 60_000);
    const users = createUserQuota([{ max: 100, windowMs: 60_000 }]);
    for (let i = 0; i < GLOBAL_MAX / 2; i++) consumeAiQuota(users, `s${i}`, { calls: 2 });
    expect(() => consumeAiQuota(users, "next")).toThrow(/ระบบมีผู้ใช้งานมาก/);
  });
});

describe("คืนโควตา (refund)", () => {
  it("คืนทั้งโควตาผู้ใช้และเพดานรวม / คืนซ้ำไม่มีผล", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 30 * 60_000);
    const users = createUserQuota([{ max: 1, windowMs: 60_000 }]);
    const refund = consumeAiQuota(users, "r1");
    expect(users.check("r1")).not.toBeNull();
    refund();
    refund();
    expect(users.check("r1")).toBeNull();
    // เพดานรวมไม่ถูกหักเกิน: ใช้ได้ครบ GLOBAL_MAX ครั้งพอดี
    for (let i = 0; i < GLOBAL_MAX; i++) consumeAiQuota(users, `g${i}`);
    expect(() => consumeAiQuota(users, "g-over")).toThrow(/ระบบมีผู้ใช้งานมาก/);
  });

  it("refund({ user: false, calls }) คืนเฉพาะเพดานรวม", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 40 * 60_000);
    const users = createUserQuota([{ max: 1, windowMs: 60_000 }]);
    consumeAiQuota(users, "r2", { calls: 2 })({ user: false, calls: 1 });
    expect(users.check("r2")).not.toBeNull();
    // เพดานรวมเหลือใช้ไป 1 → อีก GLOBAL_MAX - 1 ครั้ง
    for (let i = 0; i < GLOBAL_MAX - 1; i++) consumeAiQuota(users, `h${i}`);
    expect(() => consumeAiQuota(users, "h-over")).toThrow(/ระบบมีผู้ใช้งานมาก/);
  });
});

describe("shrinkForAi", () => {
  it("รูปใหญ่ → ย่อให้ด้านยาวไม่เกินขนาดที่กำหนด และเป็น JPEG", async () => {
    const big = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "#336699" } }).png().toBuffer();
    const result = await shrinkForAi(big, "image/png");
    expect(result.mimeType).toBe("image/jpeg");
    const meta = await sharp(Buffer.from(result.data, "base64")).metadata();
    expect(meta.width).toBe(AI_IMAGE_MAX_SIDE);
    expect(meta.height).toBe(AI_IMAGE_MAX_SIDE / 2);
  });

  it("รูปเล็กไม่ถูกขยาย", async () => {
    const small = await sharp({ create: { width: 100, height: 80, channels: 3, background: "#000" } }).png().toBuffer();
    const meta = await sharp(Buffer.from((await shrinkForAi(small, "image/png")).data, "base64")).metadata();
    expect([meta.width, meta.height]).toEqual([100, 80]);
  });

  it("ไฟล์เสีย → คืนรูปเดิมพร้อมชนิดเดิม", async () => {
    const broken = Buffer.from("not an image");
    expect(await shrinkForAi(broken, "image/webp")).toEqual({ data: broken.toString("base64"), mimeType: "image/webp" });
  });
});
