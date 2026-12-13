// ลุคที่บันทึกไว้: Visual Try-On (try_on_logs.saved_at) และ AI Stylist (stylist_liked_looks)
import { describe, it, expect, beforeEach } from "vitest";
import {
  listSavedTryOnLooks,
  saveTryOnLook,
  unsaveTryOnLook,
  SavedLookError,
} from "../../src/services/tryon/savedLookService";
import {
  likeLook,
  likedLookKey,
  LikedLookError,
  LikedLooksFullError,
  unlikeLook,
} from "../../src/services/stylistLikedLookService";
import { db } from "../helpers";

describe("ลุคจาก Visual Try-On — try_on_logs", () => {
  it("บันทึกได้เฉพาะงานของตัวเองที่สำเร็จแล้ว", async () => {
    db.tryOnLog.findFirst.mockResolvedValue(null);
    await expect(saveTryOnLook("u1", "log-of-other", "ลุค A")).rejects.toMatchObject({ status: 404 });

    db.tryOnLog.findFirst.mockResolvedValue({ status: "PENDING", saved_at: null } as any);
    await expect(saveTryOnLook("u1", "log-1", "ลุค A")).rejects.toMatchObject({ status: 400 });

    await expect(saveTryOnLook("u1", "log-1", "   ")).rejects.toBeInstanceOf(SavedLookError);
    expect(db.tryOnLog.update).not.toHaveBeenCalled();
  });

  it("บันทึกสำเร็จ → ตั้งชื่อ + เวลาบันทึก (บันทึกซ้ำคงเวลาเดิม)", async () => {
    db.tryOnLog.findFirst.mockResolvedValue({ status: "SUCCESS", saved_at: null } as any);
    await saveTryOnLook("u1", "log-1", "  ลุคไปทำงาน  ");
    const first = db.tryOnLog.update.mock.calls[0][0];
    expect(first.where).toEqual({ id: "log-1" });
    expect(first.data.look_name).toBe("ลุคไปทำงาน");
    expect(first.data.saved_at).toBeInstanceOf(Date);

    const savedAt = new Date("2026-12-01T00:00:00Z");
    db.tryOnLog.findFirst.mockResolvedValue({ status: "SUCCESS", saved_at: savedAt } as any);
    await saveTryOnLook("u1", "log-1", "ชื่อใหม่");
    expect(db.tryOnLog.update.mock.calls[1][0].data).toEqual({ look_name: "ชื่อใหม่", saved_at: savedAt });
  });

  it("ลบลุค = ล้างแค่ 2 ช่อง (ภาพยังอยู่) และลบของคนอื่นไม่ได้", async () => {
    db.tryOnLog.updateMany.mockResolvedValue({ count: 1 });
    await unsaveTryOnLook("u1", "log-1");
    expect(db.tryOnLog.updateMany).toHaveBeenCalledWith({
      where: { id: "log-1", user_id: "u1", saved_at: { not: null } },
      data: { look_name: null, saved_at: null },
    });
    expect(db.tryOnLog.delete).not.toHaveBeenCalled();

    db.tryOnLog.updateMany.mockResolvedValue({ count: 0 });
    await expect(unsaveTryOnLook("u1", "log-of-other")).rejects.toMatchObject({ status: 404 });
  });

  it("รายการลุค: เฉพาะที่บันทึกไว้ + ชื่อโมเดล", async () => {
    const savedAt = new Date("2026-12-10T00:00:00Z");
    db.tryOnLog.findMany.mockResolvedValue([
      { id: "log-1", look_name: "ลุค A", saved_at: savedAt, view: "FRONT", items: [{ product_id: "p1", color_id: null }], model_id: "m1" },
      { id: "log-2", look_name: "ลุค B", saved_at: savedAt, view: "BACK", items: [{ product_id: "p2" }], model_id: null },
    ] as any);
    db.model.findMany.mockResolvedValue([{ id: "m1", name: "พิม" }] as any);

    const looks = await listSavedTryOnLooks("u1");

    expect(db.tryOnLog.findMany.mock.calls[0][0]?.where).toEqual({
      user_id: "u1",
      status: "SUCCESS",
      saved_at: { not: null },
    });
    expect(looks[0]).toMatchObject({ id: "log-1", name: "ลุค A", view: "front", model_name: "พิม" });
    expect(looks[1]).toMatchObject({ view: "back", model_id: null, model_name: null, items: [{ product_id: "p2", color_id: null }] });
  });
});

describe("ลุคที่ถูกใจจาก AI Stylist — stylist_liked_looks", () => {
  // likeLook ล็อกต่อผู้ใช้ด้วย pg_try_advisory_xact_lock — จำลองว่าได้ lock
  beforeEach(() => {
    db.$queryRaw.mockResolvedValue([{ locked: true }] as any);
  });

  it("ถูกใจลุคใหม่ → สร้างแถว (key ไม่สนลำดับ, ตัดชิ้นซ้ำ)", async () => {
    db.product.count.mockResolvedValue(2);
    db.stylistLikedLook.findUnique.mockResolvedValue(null);
    db.stylistLikedLook.count.mockResolvedValue(3);
    db.stylistLikedLook.create.mockResolvedValue({ id: "s1" } as any);
    const r = await likeLook("u1", { name: "ลุค", occasion: "ทํางาน", items: [{ product_id: "b1" }, { product_id: "t1", color_id: "c-red" }, { product_id: "t1" }] });

    expect(r).toEqual({ look: { id: "s1" }, removedIds: [] });
    expect(db.stylistLikedLook.create.mock.calls[0][0].data).toMatchObject({
      user_id: "u1",
      look_key: "b1-t1",
      // รูปแบบเดียวกับ try_on_logs.items — color_id ไม่ส่งมา = null, ชิ้นซ้ำถูกตัด
      items: [{ product_id: "b1", color_id: null }, { product_id: "t1", color_id: "c-red" }],
      occasion: "ทำงาน",
    });
    expect(likedLookKey(["t1", "b1"])).toBe("b1-t1");
  });

  it("ถูกใจชุดเดิมซ้ำ → คืนแถวเดิม ไม่สร้างใหม่ (แม้ครบ 100 ลุค)", async () => {
    db.product.count.mockResolvedValue(2);
    db.stylistLikedLook.findUnique.mockResolvedValue({ id: "old-same" } as any);
    db.stylistLikedLook.count.mockResolvedValue(100);
    const r = await likeLook("u1", { name: "ลุค", occasion: "เดท", items: [{ product_id: "t1" }, { product_id: "b1" }] });
    expect(r).toEqual({ look: { id: "old-same" }, removedIds: [] });
    expect(db.stylistLikedLook.create).not.toHaveBeenCalled();
  });

  it("ครบ 100 ลุค ไม่ยืนยัน → 409 เพิ่มไม่ได้ / ยืนยัน → ลบลุคเก่าสุดแล้วเพิ่ม", async () => {
    db.product.count.mockResolvedValue(1);
    db.stylistLikedLook.findUnique.mockResolvedValue(null);
    db.stylistLikedLook.count.mockResolvedValue(100);
    const input = { name: "ลุค", occasion: "เดท", items: [{ product_id: "d9" }] };

    const err = await likeLook("u1", input).catch((e) => e);
    expect(err).toBeInstanceOf(LikedLooksFullError);
    expect(err).toMatchObject({ status: 409, message: "ถูกใจได้สูงสุด 100 ลุค โดยที่ลุคเก่าจะถูกลบอัตโนมัติ" });
    expect(db.stylistLikedLook.deleteMany).not.toHaveBeenCalled();
    expect(db.stylistLikedLook.create).not.toHaveBeenCalled();

    db.stylistLikedLook.findMany.mockResolvedValue([{ id: "oldest" }] as any);
    db.stylistLikedLook.create.mockResolvedValue({ id: "new" } as any);
    const r = await likeLook("u1", input, { replaceOldest: true });

    expect(db.stylistLikedLook.findMany.mock.calls[0][0]).toMatchObject({
      where: { user_id: "u1" },
      orderBy: { created_at: "asc" },
      take: 1,
    });
    expect(db.stylistLikedLook.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["oldest"] }, user_id: "u1" } });
    expect(r).toEqual({ look: { id: "new" }, removedIds: ["oldest"] });
  });

  it("สินค้าบางชิ้นไม่มีจริง/ไม่ได้วางขาย → 400 ไม่บันทึก (เช็กเฉพาะสินค้าที่ลูกค้าเห็นได้)", async () => {
    db.product.count.mockResolvedValue(1);
    const err = await likeLook("u1", { name: "ลุค", occasion: "เดท", items: [{ product_id: "t1" }, { product_id: "fake-id" }] }).catch((e) => e);
    expect(err).toMatchObject({ status: 400 });
    expect(db.product.count.mock.calls[0][0]).toMatchObject({
      where: { id: { in: ["t1", "fake-id"] }, is_active: true },
    });
    expect(db.stylistLikedLook.create).not.toHaveBeenCalled();
  });

  it("ตัดชื่อ ≤ 60 และเหตุผล ≤ 300 ตัวอักษร", async () => {
    db.product.count.mockResolvedValue(1);
    db.stylistLikedLook.findUnique.mockResolvedValue(null);
    db.stylistLikedLook.count.mockResolvedValue(0);
    db.stylistLikedLook.create.mockResolvedValue({ id: "s1" } as any);
    await likeLook("u1", { name: "ก".repeat(200), occasion: "เดท", reason: "ข".repeat(2000), items: [{ product_id: "d1" }] });
    const data = db.stylistLikedLook.create.mock.calls[0][0].data;
    expect([data.name.length, data.reason?.length]).toEqual([60, 300]);
  });

  it("ข้อมูลไม่ครบ / ไม่มีสินค้า / เกิน 6 ชิ้น → 400", async () => {
    await expect(likeLook("u1", { name: "ลุค", occasion: "เดท", items: [] })).rejects.toBeInstanceOf(LikedLookError);
    const many = Array.from({ length: 7 }, (_, i) => ({ product_id: `p${i}` }));
    await expect(likeLook("u1", { name: "ลุค", occasion: "เดท", items: many })).rejects.toMatchObject({ status: 400 });
    await expect(likeLook("u1", { occasion: "เดท", items: [{ product_id: "p1" }] })).rejects.toMatchObject({ status: 400 });
    expect(db.stylistLikedLook.create).not.toHaveBeenCalled();
  });

  it("เลิกถูกใจได้เฉพาะของตัวเอง", async () => {
    db.stylistLikedLook.deleteMany.mockResolvedValue({ count: 1 });
    await unlikeLook("u1", "s1");
    expect(db.stylistLikedLook.deleteMany).toHaveBeenCalledWith({ where: { id: "s1", user_id: "u1" } });

    db.stylistLikedLook.deleteMany.mockResolvedValue({ count: 0 });
    await expect(unlikeLook("u1", "s-of-other")).rejects.toMatchObject({ status: 404 });
  });
});
