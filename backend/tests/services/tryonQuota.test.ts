// โควตา gen รูปต่อวัน: ช่วงวันเวลาไทย, ลำดับการตัดสิน limit, และการบล็อกใน createTryOn
import { describe, it, expect, vi } from "vitest";
import { s3 } from "../../src/middlewares/upload";
import { createTryOn } from "../../src/services/tryon/tryOnService";
import { getDayWindow, resolveLimit, getQuotaStatus } from "../../src/services/tryon/quota";
import { getTryOnConfig, saveTryOnConfig } from "../../src/services/tryon/config";
import { db, tinyPng } from "../helpers";

const s3Send = s3.send as unknown as ReturnType<typeof vi.fn>;
const cfg = { limit_enabled: true, daily_limit: 3 };
const plain = { tryon_unlimited: false, daily_limit_override: null };

describe("getDayWindow — รีเซ็ตเที่ยงคืนเวลาไทย", () => {
  it("23:59 ไทย ยังเป็นวันเดิม และรีเซ็ตอีก 1 นาที", () => {
    const now = new Date("2026-12-10T16:59:00Z"); // 23:59 ICT
    const { start, resetsAt } = getDayWindow(now);
    expect(start.toISOString()).toBe("2026-12-09T17:00:00.000Z"); // 00:00 ICT ของวันที่ 10
    expect(resetsAt.toISOString()).toBe("2026-12-10T17:00:00.000Z");
  });

  it("00:01 ไทย เริ่มวันใหม่", () => {
    const { start } = getDayWindow(new Date("2026-12-10T17:01:00Z")); // 00:01 ICT ของวันที่ 11
    expect(start.toISOString()).toBe("2026-12-10T17:00:00.000Z");
  });
});

describe("resolveLimit — ลำดับการตัดสิน", () => {
  it("ค่ากลางเมื่อไม่มี override", () => {
    expect(resolveLimit(cfg, plain)).toEqual({ limit: 3, source: "default" });
  });
  it("override รายบัญชีชนะค่ากลาง (รวมถึง 0)", () => {
    expect(resolveLimit(cfg, { ...plain, daily_limit_override: 50 })).toEqual({ limit: 50, source: "override" });
    expect(resolveLimit(cfg, { ...plain, daily_limit_override: 0 })).toEqual({ limit: 0, source: "override" });
  });
  it("unlimited ชนะ override", () => {
    expect(resolveLimit(cfg, { tryon_unlimited: true, daily_limit_override: 5 })).toEqual({ limit: null, source: "unlimited" });
  });
  it("ปิด limit ทั้งระบบ → ไม่จำกัดทุกคน", () => {
    expect(resolveLimit({ ...cfg, limit_enabled: false }, plain)).toEqual({ limit: null, source: "disabled" });
  });
});

describe("getQuotaStatus", () => {
  it("นับเฉพาะ SUCCESS/PENDING ที่ไม่ใช่ cache และยังไม่ถูกคืน", async () => {
    db.user.findUnique.mockResolvedValue(plain as any);
    db.tryOnLog.count.mockResolvedValue(2);
    const q = await getQuotaStatus("u1", { ...(await getTryOnConfig()), ...cfg } as any);
    expect(q).toMatchObject({ limit: 3, used: 2, remaining: 1, unlimited: false });
    const where = db.tryOnLog.count.mock.calls.at(-1)![0]!.where as any;
    expect(where.status).toEqual({ in: ["SUCCESS", "PENDING"] });
    expect(where.refunded_at).toBeNull();
    expect(where.OR).toEqual([{ provider: null }, { provider: { not: "cache" } }]);
  });
});

describe("saveTryOnConfig — validate ค่า rate limit", () => {
  it("ค่าที่ไม่ถูกต้องถูกเมินและคงค่าเดิม", async () => {
    db.aiConfig.findUnique.mockResolvedValue(null);
    const saved = await saveTryOnConfig({ daily_limit: -1, max_pending: 0 } as any, "a1");
    expect(saved.daily_limit).toBe(3);
    expect(saved.max_pending).toBe(2);
  });
  it("รับค่าที่ถูกต้อง", async () => {
    db.aiConfig.findUnique.mockResolvedValue(null);
    const saved = await saveTryOnConfig({ daily_limit: 10, max_pending: 3, limit_enabled: false }, "a1");
    expect(saved).toMatchObject({ daily_limit: 10, max_pending: 3, limit_enabled: false });
  });
});

describe("createTryOn — บล็อกเมื่อโควตาหมด", () => {
  const setup = (user: Record<string, unknown>, used: number) => {
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.body.findFirst.mockResolvedValue({ images: [{ s3: "body-images/u1/front.png" }] } as any);
    db.product.findFirst.mockResolvedValue({
      id: "p1", name: "สินค้า", brand_id: "b1", colors: [{ id: "c1", name: "ดำ" }],
      images: [{ s3_key: "brand-products/b1/a.png", piece: "SET", color_id: "c1" }],
    } as any);
    db.tryOnLog.findFirst.mockResolvedValue(null);
    // เรียก count 2 ครั้ง: งานค้าง (PENDING) แล้วจำนวนที่ใช้วันนี้
    db.tryOnLog.count.mockImplementation((async (a: any) => (a.where.status === "PENDING" ? 0 : used)) as any);
    db.user.findUnique.mockResolvedValue(user as any);
    db.tryOnLog.create.mockImplementation((async (a: any) => ({ id: "log-1", ...a.data })) as any);
    s3Send.mockImplementation(async (cmd: any) =>
      cmd.constructor.name === "GetObjectCommand"
        ? { Body: { transformToByteArray: async () => new Uint8Array(tinyPng) } }
        : {}
    );
    vi.stubGlobal("fetch", vi.fn(async () => new Response(tinyPng, { status: 200 })));
  };
  const run = () => createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }] });

  it("ใช้ครบ 3 รูป → 429 พร้อมข้อความบอกจำนวน", async () => {
    setup(plain, 3);
    await expect(run()).rejects.toMatchObject({ status: 429, message: expect.stringContaining("3/3") });
  });

  it("มีคำขออื่นของผู้ใช้คนเดียวกันกำลังจองอยู่ (ไม่ได้ lock) → 429 ไม่สร้างงาน", async () => {
    setup(plain, 0);
    db.$queryRaw.mockResolvedValue([{ locked: false }] as any);
    await expect(run()).rejects.toMatchObject({ status: 429 });
    expect(db.tryOnLog.create).not.toHaveBeenCalled();
  });

  it("บัญชี unlimited ผ่านแม้ใช้เกินค่ากลาง", async () => {
    setup({ tryon_unlimited: true, daily_limit_override: null }, 999);
    await expect(run()).resolves.toMatchObject({ status: "PENDING" });
  });

  it("override 50 → ผ่านเมื่อใช้ไป 10", async () => {
    setup({ tryon_unlimited: false, daily_limit_override: 50 }, 10);
    await expect(run()).resolves.toMatchObject({ status: "PENDING" });
  });
});
