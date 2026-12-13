// /admin/* — Super Admin เท่านั้น
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import app from "../../src/app";
import { ai } from "../../lib/gemini";
import { sendAppealDecisionEmail, sendBrandApprovedEmail } from "../../src/services/emailService";
import { s3 } from "../../src/middlewares/upload";
import { db, asSuperAdmin, asShopAdmin, asShopper, superAdmin, tinyPng } from "../helpers";

const generateContent = ai.models.generateContent as unknown as ReturnType<typeof vi.fn>;
const s3Send = s3.send as unknown as ReturnType<typeof vi.fn>;

describe("สิทธิ์ /admin", () => {
  it.each(["/admin/dashboard", "/admin/brands", "/admin/users", "/admin/appeals", "/admin/ai-prompts", "/admin/models"])(
    "%s: ไม่ login → 401, SHOP_ADMIN → 403, shopper token → 401",
    async (path) => {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set(asShopAdmin())).status).toBe(403);
      expect((await request(app).get(path).set(asShopper())).status).toBe(401);
    }
  );
});

describe("/admin/brands (อนุมัติร้าน)", () => {
  it("GET รายการร้าน", async () => {
    const headers = asSuperAdmin();
    db.brand.findMany.mockResolvedValue([{ id: "b1" }] as any);
    const res = await request(app).get("/admin/brands").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it("GET /:id → ลิงก์ไฟล์ทะเบียนพาณิชย์แบบ presigned", async () => {
    const headers = asSuperAdmin();
    db.brand.findUnique.mockResolvedValue({ id: "b1", ebiz_registration: "BrandDoc/a.pdf" } as any);
    const res = await request(app).get("/admin/brands/b1").set(headers);
    expect(res.body.ebiz_file_url).toBe("https://signed.test/BrandDoc/a.pdf");
    expect(res.body.ebiz_registration).toBeUndefined();
  });

  it("GET /:id ไม่พบ → 404", async () => {
    const headers = asSuperAdmin();
    db.brand.findUnique.mockResolvedValue(null);
    expect((await request(app).get("/admin/brands/x").set(headers)).status).toBe(404);
  });

  it("PUT status ไม่ถูกต้อง → 400", async () => {
    const res = await request(app).put("/admin/brands/b1/status").set(asSuperAdmin()).send({ status: "OK" });
    expect(res.status).toBe(400);
  });

  it("PUT APPROVED → สร้างบัญชี admin ให้เจ้าของ, ผูกเป็น OWNER, ส่งอีเมล", async () => {
    const headers = asSuperAdmin();
    db.brand.findUnique.mockResolvedValue({ id: "b1", email: "o@shop.com", owner_name: "O", status: "PENDING" } as any);
    db.brand.update.mockResolvedValue({ id: "b1", brand_name: "Shop", owner_name: "O", email: "o@shop.com", slug: "shop" } as any);
    db.admin.upsert.mockResolvedValue({ id: "owner-admin" } as any);

    const res = await request(app).put("/admin/brands/b1/status").set(headers).send({ status: "APPROVED" });

    expect(res.status).toBe(200);
    expect(res.body.owner_linked).toBe(true);
    expect(db.admin.upsert.mock.calls[0][0].create).toMatchObject({ email: "o@shop.com", role: "SHOP_ADMIN" });
    expect(db.brandMember.upsert.mock.calls[0][0].create).toEqual({ brand_id: "b1", admin_id: "owner-admin", role: "OWNER" });
    expect(sendBrandApprovedEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "o@shop.com" }));
  });

  it("PUT REJECTED → ไม่สร้าง owner และไม่ส่งอีเมลอนุมัติ", async () => {
    const headers = asSuperAdmin();
    db.brand.findUnique.mockResolvedValue({ id: "b1", email: "o@shop.com", owner_name: "O" } as any);
    db.brand.update.mockResolvedValue({ id: "b1", email: "o@shop.com", slug: "shop" } as any);
    const res = await request(app).put("/admin/brands/b1/status").set(headers).send({ status: "REJECTED" });
    expect(res.status).toBe(200);
    expect(res.body.owner_linked).toBe(false);
    expect(db.admin.upsert).not.toHaveBeenCalled();
    expect(sendBrandApprovedEmail).not.toHaveBeenCalled();
  });

  it("PUT ร้านไม่มีอยู่ → 404", async () => {
    const headers = asSuperAdmin();
    db.brand.findUnique.mockResolvedValue(null);
    expect((await request(app).put("/admin/brands/x/status").set(headers).send({ status: "APPROVED" })).status).toBe(404);
  });

  it("DELETE ร้าน → ลบไฟล์ทะเบียนด้วย", async () => {
    const headers = asSuperAdmin();
    db.brand.findUnique.mockResolvedValue({ id: "b1", ebiz_registration: "BrandDoc/a.pdf", slug: "shop" } as any);
    const res = await request(app).delete("/admin/brands/b1").set(headers);
    expect(res.status).toBe(200);
    expect(db.brand.delete).toHaveBeenCalledWith({ where: { id: "b1" } });
  });

  it("GET /brands/members → สมาชิกทุกร้านแบบแบน", async () => {
    const headers = asSuperAdmin();
    db.brandMember.findMany.mockResolvedValue([
      { id: "m1", role: "OWNER", created_at: new Date(), admin: { id: "a", name: "A", email: "a@x" }, brand: { id: "b1", brand_name: "S", status: "APPROVED" } },
    ] as any);
    const res = await request(app).get("/admin/brands/members").set(headers);
    expect(res.body[0]).toMatchObject({ name: "A", brand_name: "S", role: "OWNER" });
  });
});

describe("/admin/users", () => {
  it("GET รายชื่อ shopper", async () => {
    const headers = asSuperAdmin();
    db.user.findMany.mockResolvedValue([{ id: "u1" }] as any);
    expect((await request(app).get("/admin/users").set(headers)).body).toHaveLength(1);
  });

  it("PUT status ไม่ถูกต้อง → 400", async () => {
    const res = await request(app).put("/admin/users/u1/status").set(asSuperAdmin()).send({ status: "banned" });
    expect(res.status).toBe(400);
  });

  it("PUT ระงับบัญชี", async () => {
    const headers = asSuperAdmin();
    db.user.findUnique.mockResolvedValue({ id: "u1" } as any);
    db.user.update.mockResolvedValue({ id: "u1", status: "suspended" } as any);
    const res = await request(app).put("/admin/users/u1/status").set(headers).send({ status: "suspended" });
    expect(res.status).toBe(200);
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { status: "suspended" } });
  });

  it("PUT ผู้ใช้ไม่พบ → 404", async () => {
    const headers = asSuperAdmin();
    db.user.findUnique.mockResolvedValue(null);
    expect((await request(app).put("/admin/users/x/status").set(headers).send({ status: "active" })).status).toBe(404);
  });

  it("DELETE ติด foreign key → 409", async () => {
    const headers = asSuperAdmin();
    db.user.findUnique.mockResolvedValue({ id: "u1" } as any);
    db.image.findMany.mockResolvedValue([]);
    db.clothing.findMany.mockResolvedValue([]);
    db.tryOnLog.findMany.mockResolvedValue([]);
    db.user.delete.mockRejectedValue(Object.assign(new Error("fk"), { code: "P2003" }));
    expect((await request(app).delete("/admin/users/u1").set(headers)).status).toBe(409);
  });

  it("DELETE สำเร็จ + ลบรูปร่างกายใน S3", async () => {
    const headers = asSuperAdmin();
    db.user.findUnique.mockResolvedValue({ id: "u1" } as any);
    db.image.findMany.mockResolvedValue([{ s3: "https://b.s3.amazonaws.com/body-images/u1/front.png" }] as any);
    db.clothing.findMany.mockResolvedValue([]);
    db.tryOnLog.findMany.mockResolvedValue([]);
    expect((await request(app).delete("/admin/users/u1").set(headers)).status).toBe(200);
    expect(db.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
    expect(s3Send.mock.calls.map((c) => c[0].input.Key)).toEqual(["body-images/u1/front.png"]);
  });

  describe("PATCH /:id/tryon-quota", () => {
    const patch = (headers: Record<string, string>, body: object) =>
      request(app).patch("/admin/users/u1/tryon-quota").set(headers).send(body);

    it.each([
      [{ unlimited: true }, { tryon_unlimited: true }],
      [{ daily_limit_override: 10 }, { daily_limit_override: 10 }],
      [{ daily_limit_override: 0 }, { daily_limit_override: 0 }],
      [{ unlimited: false, daily_limit_override: null }, { tryon_unlimited: false, daily_limit_override: null }],
    ])("%j → บันทึก", async (body, data) => {
      const headers = asSuperAdmin();
      db.user.findUnique.mockResolvedValue({ id: "u1" } as any);
      db.user.update.mockResolvedValue({ id: "u1" } as any);
      expect((await patch(headers, body)).status).toBe(200);
      expect(db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data });
    });

    it.each([
      {}, { unlimited: "yes" }, { daily_limit_override: -1 }, { daily_limit_override: 1.5 },
      { daily_limit_override: 1001 }, { daily_limit_override: "5" },
    ])("%j → 400", async (body) => {
      expect((await patch(asSuperAdmin(), body)).status).toBe(400);
      expect(db.user.update).not.toHaveBeenCalled();
    });

    it("ผู้ใช้ไม่พบ → 404, SHOP_ADMIN → 403", async () => {
      const headers = asSuperAdmin();
      db.user.findUnique.mockResolvedValue(null);
      expect((await patch(headers, { unlimited: true })).status).toBe(404);
      expect((await patch(asShopAdmin(), { unlimited: true })).status).toBe(403);
    });
  });
});

describe("/admin/appeals (พิจารณาคำร้องปลดระงับ)", () => {
  const pendingAppeal = { id: "ap1", user_id: "u1", status: "PENDING", user: { id: "u1", name: "U", email: "u@x.com" } };

  it("GET กรองตามสถานะ", async () => {
    const headers = asSuperAdmin();
    db.appeal.findMany.mockResolvedValue([] as any);
    await request(app).get("/admin/appeals?status=PENDING").set(headers);
    expect(db.appeal.findMany.mock.calls[0][0]!.where).toEqual({ status: "PENDING" });
  });

  it("GET สถานะแปลก ๆ → ไม่กรอง", async () => {
    const headers = asSuperAdmin();
    db.appeal.findMany.mockResolvedValue([] as any);
    await request(app).get("/admin/appeals?status=HACK").set(headers);
    expect(db.appeal.findMany.mock.calls[0][0]!.where).toEqual({});
  });

  it("decision ไม่ถูกต้อง → 400", async () => {
    expect((await request(app).post("/admin/appeals/ap1/decision").set(asSuperAdmin()).send({ decision: "MAYBE" })).status).toBe(400);
  });

  it("ปฏิเสธโดยไม่ใส่เหตุผล → 400", async () => {
    expect((await request(app).post("/admin/appeals/ap1/decision").set(asSuperAdmin()).send({ decision: "REJECTED" })).status).toBe(400);
  });

  it("คำร้องถูกพิจารณาไปแล้ว → 409", async () => {
    const headers = asSuperAdmin();
    db.appeal.findUnique.mockResolvedValue({ ...pendingAppeal, status: "APPROVED" } as any);
    expect((await request(app).post("/admin/appeals/ap1/decision").set(headers).send({ decision: "APPROVED" })).status).toBe(409);
  });

  it("อนุมัติ → ปลดระงับบัญชี + ส่งอีเมล", async () => {
    const headers = asSuperAdmin();
    db.appeal.findUnique.mockResolvedValue(pendingAppeal as any);
    db.appeal.update.mockResolvedValue({ id: "ap1", status: "APPROVED" } as any);
    const res = await request(app).post("/admin/appeals/ap1/decision").set(headers).send({ decision: "APPROVED" });
    expect(res.status).toBe(200);
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { status: "active" } });
    expect(db.appeal.update.mock.calls[0][0].data).toMatchObject({ status: "APPROVED", decided_by: superAdmin.id });
    expect(sendAppealDecisionEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "u@x.com", decision: "APPROVED" }));
  });

  it("ปฏิเสธพร้อมเหตุผล → ไม่ปลดระงับ", async () => {
    const headers = asSuperAdmin();
    db.appeal.findUnique.mockResolvedValue(pendingAppeal as any);
    db.appeal.update.mockResolvedValue({ id: "ap1", status: "REJECTED" } as any);
    const res = await request(app).post("/admin/appeals/ap1/decision").set(headers).send({ decision: "REJECTED", admin_note: "ผิดกฎซ้ำ" });
    expect(res.status).toBe(200);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("/admin/ai-reports", () => {
  it("GET → ส่งภาพลองชุดที่ถูกรายงานเป็น presigned URL โดยไม่เผย key", async () => {
    const headers = asSuperAdmin();
    db.aiReport.findMany.mockResolvedValue([
      { id: "r1", tryOnLog: { result_s3_key: "tryon/u1/a.jpg" } },
    ] as any);
    const res = await request(app).get("/admin/ai-reports").set(headers);
    expect(res.body[0]).toEqual({ id: "r1", try_on_image_url: "https://signed.test/tryon/u1/a.jpg" });
  });

  it("PUT status ไม่ถูกต้อง → 400", async () => {
    expect((await request(app).put("/admin/ai-reports/r1/status").set(asSuperAdmin()).send({ status: "DONE" })).status).toBe(400);
  });

  it("PUT บันทึกยาวเกิน 1000 → 400", async () => {
    const res = await request(app).put("/admin/ai-reports/r1/status").set(asSuperAdmin()).send({ status: "APPROVED", admin_note: "x".repeat(1001) });
    expect(res.status).toBe(400);
  });

  it("PUT ไม่พบ → 404", async () => {
    const headers = asSuperAdmin();
    db.aiReport.findUnique.mockResolvedValue(null);
    expect((await request(app).put("/admin/ai-reports/x/status").set(headers).send({ status: "APPROVED" })).status).toBe(404);
  });

  it("PUT APPROVED → บันทึกผู้จัดการ, กลับเป็น PENDING → ล้างผู้จัดการ", async () => {
    const headers = asSuperAdmin();
    db.aiReport.findUnique.mockResolvedValue({ id: "r1" } as any);
    db.aiReport.update.mockResolvedValue({ id: "r1", tryOnLog: null } as any);
    await request(app).put("/admin/ai-reports/r1/status").set(headers).send({ status: "APPROVED", admin_note: " ok " });
    expect(db.aiReport.update.mock.calls[0][0].data).toMatchObject({ status: "APPROVED", admin_note: "ok", handled_by: superAdmin.id });

    await request(app).put("/admin/ai-reports/r1/status").set(headers).send({ status: "PENDING" });
    expect(db.aiReport.update.mock.calls[1][0].data).toMatchObject({ handled_by: null, handled_at: null });
  });
});

describe("/admin/owner-transfer-requests", () => {
  const pending = { id: "t1", brand_id: "b1", current_owner_member_id: "m-old", new_owner_email: "New@x.com", status: "PENDING" };

  it("GET รายการ", async () => {
    const headers = asSuperAdmin();
    db.ownerTransferRequest.findMany.mockResolvedValue([] as any);
    expect((await request(app).get("/admin/owner-transfer-requests").set(headers)).status).toBe(200);
  });

  it("decision ไม่ถูกต้อง → 400", async () => {
    expect((await request(app).post("/admin/owner-transfer-requests/t1/decision").set(asSuperAdmin()).send({})).status).toBe(400);
  });

  it("ไม่พบ → 404", async () => {
    const headers = asSuperAdmin();
    db.ownerTransferRequest.findUnique.mockResolvedValue(null);
    expect((await request(app).post("/admin/owner-transfer-requests/x/decision").set(headers).send({ decision: "APPROVED" })).status).toBe(404);
  });

  it("ตัดสินไปแล้ว → 409", async () => {
    const headers = asSuperAdmin();
    db.ownerTransferRequest.findUnique.mockResolvedValue({ ...pending, status: "REJECTED" } as any);
    expect((await request(app).post("/admin/owner-transfer-requests/t1/decision").set(headers).send({ decision: "APPROVED" })).status).toBe(409);
  });

  it("ผู้ยื่นไม่ได้เป็น OWNER แล้ว (คำขอเก่า) → 409", async () => {
    const headers = asSuperAdmin();
    db.ownerTransferRequest.findUnique.mockResolvedValue(pending as any);
    db.brandMember.findFirst.mockResolvedValue(null);
    expect((await request(app).post("/admin/owner-transfer-requests/t1/decision").set(headers).send({ decision: "APPROVED" })).status).toBe(409);
  });

  it("อนุมัติ → OWNER เดิมเป็น ADMIN, อีเมลใหม่เป็น OWNER", async () => {
    const headers = asSuperAdmin();
    db.ownerTransferRequest.findUnique.mockResolvedValue(pending as any);
    db.brandMember.findFirst.mockResolvedValue({ id: "m-old" } as any);
    db.admin.upsert.mockResolvedValue({ id: "new-admin" } as any);
    db.ownerTransferRequest.update.mockResolvedValue({ id: "t1", status: "APPROVED" } as any);
    db.brand.findUnique.mockResolvedValue({ slug: "shop" } as any);

    const res = await request(app).post("/admin/owner-transfer-requests/t1/decision").set(headers).send({ decision: "APPROVED" });

    expect(res.status).toBe(200);
    expect(db.brandMember.update).toHaveBeenCalledWith({ where: { id: "m-old" }, data: { role: "ADMIN" } });
    expect(db.admin.upsert.mock.calls[0][0].where).toEqual({ email: "new@x.com" });
    expect(db.brandMember.upsert.mock.calls[0][0].update).toEqual({ role: "OWNER" });
  });

  it("ปฏิเสธ → ไม่เปลี่ยน role ใคร", async () => {
    const headers = asSuperAdmin();
    db.ownerTransferRequest.findUnique.mockResolvedValue(pending as any);
    db.brandMember.findFirst.mockResolvedValue({ id: "m-old" } as any);
    db.ownerTransferRequest.update.mockResolvedValue({ id: "t1", status: "REJECTED" } as any);
    const res = await request(app).post("/admin/owner-transfer-requests/t1/decision").set(headers).send({ decision: "REJECTED" });
    expect(res.status).toBe(200);
    expect(db.brandMember.update).not.toHaveBeenCalled();
    expect(db.brandMember.upsert).not.toHaveBeenCalled();
  });
});

describe("/admin/models (โมเดลสำหรับ Try-On)", () => {
  const modelRow = {
    id: "m1", name: "Ann", gender: "FEMALE", bust: null, waist: null, hips: null, height: 165,
    image_front: "model-images/f.png", image_back: null, image_left: null, image_right: null,
    supported_sizes: ["S"], is_active: true, is_selectable: true, created_at: new Date(),
  };

  it("POST ไม่มีชื่อ/ส่วนสูง → 400", async () => {
    const res = await request(app).post("/admin/models").set(asSuperAdmin()).field("name", "");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/ชื่อโมเดล/);
    expect(res.body.error).toMatch(/ส่วนสูง/);
  });

  it("POST สัดส่วนนอกช่วง 20–300 → 400", async () => {
    const res = await request(app).post("/admin/models").set(asSuperAdmin()).field("name", "A").field("height", "500");
    expect(res.status).toBe(400);
  });

  it("POST ไม่มีรูปหน้า → 400", async () => {
    const res = await request(app).post("/admin/models").set(asSuperAdmin()).field("name", "A").field("height", "165");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/รูปด้านหน้า/);
  });

  it("POST สำเร็จ → 201 รูปเป็น presigned URL", async () => {
    const headers = asSuperAdmin();
    db.model.create.mockImplementation((async (a: any) => ({ ...modelRow, ...a.data })) as any);
    const res = await request(app)
      .post("/admin/models")
      .set(headers)
      .field("name", "Ann")
      .field("height", "165")
      .field("gender", "female")
      .attach("image_front", tinyPng, { filename: "f.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(res.body.gender).toBe("FEMALE");
    expect(res.body.image_front).toMatch(/^https:\/\/signed\.test\/model-images\//);
  });

  it("PUT ล้างรูปหน้าโดยไม่เลือกใหม่ → 400", async () => {
    const headers = asSuperAdmin();
    db.model.findUnique.mockResolvedValue(modelRow as any);
    const res = await request(app)
      .put("/admin/models/m1")
      .set(headers)
      .field("name", "Ann")
      .field("height", "165")
      .field("remove_images", '["image_front"]');
    expect(res.status).toBe(400);
  });

  it("PUT status ไม่ใช่ boolean → 400", async () => {
    expect((await request(app).put("/admin/models/m1/status").set(asSuperAdmin()).send({ is_active: "yes" })).status).toBe(400);
  });

  it("DELETE ไม่พบ → 404", async () => {
    const headers = asSuperAdmin();
    db.model.findUnique.mockResolvedValue(null);
    expect((await request(app).delete("/admin/models/x").set(headers)).status).toBe(404);
  });
});

describe("/admin/ai-config/tryon", () => {
  it("GET ยังไม่ตั้งค่า → ค่าเริ่มต้น (bfl + fallback fal)", async () => {
    const headers = asSuperAdmin();
    db.aiConfig.findUnique.mockResolvedValue(null);
    const res = await request(app).get("/admin/ai-config/tryon").set(headers);
    expect(res.body).toMatchObject({ provider: "bfl", fallbacks: ["fal", "fal-edit"] });
    expect(res.body.prompt_template).toContain("{garments}");
  });

  it("PUT provider ไม่รู้จัก / prompt ไม่มี {garments} → คงค่าเดิม", async () => {
    const headers = asSuperAdmin();
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.aiConfig.upsert.mockResolvedValue({} as any);
    const res = await request(app).put("/admin/ai-config/tryon").set(headers).send({ provider: "openai", prompt_template: "no var" });
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe("bfl");
    expect(res.body.prompt_template).toContain("{garments}");
  });
});

describe("/admin/ai-prompts (จัดการ prompt)", () => {
  const row = {
    id: "pr1", key: "BODY_TYPE_ANALYSIS", name: "Body", description: null, system_prompt: "sys",
    user_prompt_template: "height {{height}}", variables: [{ name: "height", label: "ส่วนสูง" }], model: "gemini-test",
    temperature: 0, max_output_tokens: 1024, response_format: "JSON", response_schema: null, status: "DRAFT",
    published_version: null, has_unpublished_changes: true, updated_by: null, created_at: new Date(), updated_at: new Date(),
  };

  it("GET /:id ไม่พบ → 404", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(null);
    expect((await request(app).get("/admin/ai-prompts/x").set(headers)).status).toBe(404);
  });

  it("PUT draft template ว่าง → 400", async () => {
    const res = await request(app).put("/admin/ai-prompts/pr1/draft").set(asSuperAdmin()).send({ user_prompt_template: "" });
    expect(res.status).toBe(400);
  });

  it("PUT draft temperature เกิน 2 → 400", async () => {
    const res = await request(app).put("/admin/ai-prompts/pr1/draft").set(asSuperAdmin()).send({ user_prompt_template: "x", temperature: 5 });
    expect(res.status).toBe(400);
  });

  it("PUT draft response_schema ไม่ใช่ JSON → 400", async () => {
    const res = await request(app).put("/admin/ai-prompts/pr1/draft").set(asSuperAdmin()).send({ user_prompt_template: "x", response_schema: "{bad" });
    expect(res.status).toBe(400);
  });

  it("PUT draft สำเร็จ → has_unpublished_changes = true", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(row as any);
    db.aiPrompt.update.mockImplementation((async (a: any) => ({ ...row, ...a.data })) as any);
    db.admin.findMany.mockResolvedValue([{ id: superAdmin.id, name: "Super" }] as any);
    const res = await request(app).put("/admin/ai-prompts/pr1/draft").set(headers).send({ user_prompt_template: "new {{height}}" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ has_unpublished_changes: true, updated_by: { id: superAdmin.id, name: "Super" } });
  });

  it("publish → สร้างเวอร์ชันถัดไป และตั้ง published_version", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(row as any);
    db.aiPromptVersion.findFirst.mockResolvedValue({ version: 3 } as any);
    db.aiPromptVersion.create.mockImplementation((async (a: any) => ({ id: "v4", created_at: new Date(), ...a.data })) as any);
    db.aiPrompt.update.mockImplementation((async (a: any) => ({ ...row, ...a.data })) as any);
    db.admin.findMany.mockResolvedValue([] as any);

    const res = await request(app).post("/admin/ai-prompts/pr1/publish").set(headers).send({ change_note: " แก้ภาษา " });

    expect(res.status).toBe(200);
    expect(res.body.version).toMatchObject({ version: 4, change_note: "แก้ภาษา" });
    expect(res.body.prompt).toMatchObject({ status: "PUBLISHED", published_version: 4, has_unpublished_changes: false });
  });

  it("restore เวอร์ชันที่ไม่มี → 404", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(row as any);
    db.aiPromptVersion.findFirst.mockResolvedValue(null);
    expect((await request(app).post("/admin/ai-prompts/pr1/versions/v9/restore").set(headers)).status).toBe(404);
  });

  it("activate เวอร์ชันเก่า → published_version เปลี่ยน, ระบุว่า draft ต่างจากเวอร์ชันที่ใช้", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(row as any);
    db.aiPromptVersion.findFirst.mockResolvedValue({ id: "v1", version: 1, snapshot: { system_prompt: "old" } } as any);
    db.aiPrompt.update.mockImplementation((async (a: any) => ({ ...row, ...a.data })) as any);
    db.admin.findMany.mockResolvedValue([] as any);
    const res = await request(app).post("/admin/ai-prompts/pr1/versions/v1/activate").set(headers);
    expect(res.body).toMatchObject({ published_version: 1, has_unpublished_changes: true });
  });

  it("test playground → เรียก Gemini ด้วยค่าตัวแปร และรายงานตัวแปรที่ขาด", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(row as any);
    generateContent.mockResolvedValue({ text: '{"ok":true}', usageMetadata: { totalTokenCount: 10 } });
    const res = await request(app)
      .post("/admin/ai-prompts/pr1/test")
      .set(headers)
      .field("payload", JSON.stringify({ values: {} }));
    expect(res.status).toBe(200);
    expect(res.body.parsed).toEqual({ ok: true });
    expect(res.body.missing_variables).toEqual(["height"]);
    expect(res.body.usage.total_tokens).toBe(10);
  });

  it("test payload ไม่ใช่ JSON → 400", async () => {
    const headers = asSuperAdmin();
    const res = await request(app).post("/admin/ai-prompts/pr1/test").set(headers).field("payload", "{bad");
    expect(res.status).toBe(400);
  });

  it("test เกิน 5 ครั้ง/นาที → 429", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(row as any);
    generateContent.mockResolvedValue({ text: "{}" });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await request(app).post("/admin/ai-prompts/pr1/test").set(headers)).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it.each<[string, Record<string, unknown>]>([
    ["response_format ไม่รู้จัก", { response_format: "XML" }],
    ["variables ไม่ใช่ array", { variables: "x" }],
    ["variable ไม่ใช่ object", { variables: [1] }],
    ["variable ไม่มีชื่อ", { variables: [{ label: "L" }] }],
    ["max_output_tokens ต่ำเกิน", { max_output_tokens: 1 }],
  ])("PUT draft %s → 400", async (_label, body) => {
    const res = await request(app).put("/admin/ai-prompts/pr1/draft").set(asSuperAdmin()).send({ user_prompt_template: "x", ...body });
    expect(res.status).toBe(400);
    expect(db.aiPrompt.update).not.toHaveBeenCalled();
  });

  it("GET รายการเวอร์ชัน → พร้อมชื่อผู้สร้าง", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue(row as any);
    db.aiPromptVersion.findMany.mockResolvedValue([
      { id: "v2", version: 2, snapshot: {}, change_note: null, created_by: superAdmin.id, created_at: new Date() },
      { id: "v1", version: 1, snapshot: {}, change_note: null, created_by: null, created_at: new Date() },
    ] as any);
    db.admin.findMany.mockResolvedValue([{ id: superAdmin.id, name: "Super" }] as any);
    const res = await request(app).get("/admin/ai-prompts/pr1/versions").set(headers);
    const list = res.body.versions ?? res.body;
    expect(list.map((v: any) => v.created_by?.name ?? null)).toEqual(["Super", null]);
  });

  it("restore สำเร็จ → โหลดลงฉบับร่าง ไม่เปลี่ยนเวอร์ชันที่ใช้งาน", async () => {
    const headers = asSuperAdmin();
    db.aiPrompt.findUnique.mockResolvedValue({ ...row, published_version: 2 } as any);
    db.aiPromptVersion.findFirst.mockResolvedValue({ id: "v1", version: 1, snapshot: { system_prompt: "old", response_format: "TEXT" } } as any);
    db.aiPrompt.update.mockImplementation((async (a: any) => ({ ...row, published_version: 2, ...a.data })) as any);
    db.admin.findMany.mockResolvedValue([] as any);
    const res = await request(app).post("/admin/ai-prompts/pr1/versions/v1/restore").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ system_prompt: "old", response_format: "TEXT", published_version: 2, has_unpublished_changes: true });
  });

  describe("DELETE draft (ทิ้งฉบับร่าง)", () => {
    const discard = (headers: Record<string, string>) => request(app).delete("/admin/ai-prompts/pr1/draft").set(headers);
    const echoUpdate = () => db.aiPrompt.update.mockImplementation((async (a: any) => ({ ...row, ...a.data })) as any);

    it("เคยเผยแพร่ → กลับไปเวอร์ชันที่ใช้งาน", async () => {
      const headers = asSuperAdmin();
      db.aiPrompt.findUnique.mockResolvedValue({ ...row, published_version: 2 } as any);
      db.aiPromptVersion.findUnique.mockResolvedValue({ snapshot: { system_prompt: "live" } } as any);
      db.admin.findMany.mockResolvedValue([] as any);
      echoUpdate();
      const res = await discard(headers);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ system_prompt: "live", has_unpublished_changes: false });
    });

    it("ยังไม่เคยเผยแพร่ → กลับไปค่าเริ่มต้นของระบบ", async () => {
      const { DEFAULT_AI_PROMPTS } = await import("../../src/services/aiPromptDefaults");
      const fallback = DEFAULT_AI_PROMPTS[0];
      const headers = asSuperAdmin();
      db.aiPrompt.findUnique.mockResolvedValue({ ...row, key: fallback.key } as any);
      db.admin.findMany.mockResolvedValue([] as any);
      echoUpdate();
      const res = await discard(headers);
      expect(res.status).toBe(200);
      expect(res.body.user_prompt_template).toBe(fallback.user_prompt_template);
    });

    it("ไม่มีเวอร์ชันให้ย้อน → 409", async () => {
      const headers = asSuperAdmin();
      db.aiPrompt.findUnique.mockResolvedValue({ ...row, key: "UNKNOWN" } as any);
      expect((await discard(headers)).status).toBe(409);
      expect(db.aiPrompt.update).not.toHaveBeenCalled();
    });
  });


});

describe("/admin/dashboard, /admin/products", () => {
  it("GET /products/stats → นับตามผลตรวจคุณภาพ", async () => {
    const headers = asSuperAdmin();
    db.product.findMany.mockResolvedValue([
      { images: [{ quality_status: "PASSED" }] },
      { images: [{ quality_status: "PASSED" }, { quality_status: "FAILED" }] },
      { images: [] },
    ] as any);
    const res = await request(app).get("/admin/products/stats").set(headers);
    expect(res.body.stats).toEqual({ total: 3, pass: 1, fail: 1, pending: 1 });
  });

  it("GET /products → สรุปคุณภาพ + thumbnail", async () => {
    const headers = asSuperAdmin();
    db.product.findMany.mockResolvedValue([
      { id: "p1", name: "A", sku: null, is_active: true, brand: { id: "b1", brand_name: "S" }, images: [{ s3_key: "k.png", quality_status: "PENDING" }] },
    ] as any);
    const res = await request(app).get("/admin/products").set(headers);
    expect(res.body.products[0]).toMatchObject({ quality: "PENDING", thumbnail: "https://signed.test/k.png", brand: { name: "S" } });
  });
});
