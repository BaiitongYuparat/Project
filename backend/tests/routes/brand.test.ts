// /brands — สมัครร้าน, สิทธิ์เข้าร้าน, จัดการสมาชิก (OWNER/ADMIN), โอนความเป็นเจ้าของ, ตั้งค่าร้าน
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { Prisma } from "@prisma/client";
import app from "../../src/app";
import { db, asBrandMember, asShopAdmin, asSuperAdmin, shopAdmin, tinyPng } from "../helpers";

const pdf = Buffer.from("%PDF-1.4 test");

describe("POST /brands/register (สมัครร้าน — ไม่ต้อง login)", () => {
  const form = (req: request.Test, over: Record<string, string> = {}) => {
    const fields = {
      brand_name: "My Shop",
      owner_name: "Owner",
      email: "Owner@Shop.com",
      store_url: "https://myshop.com",
      ...over,
    };
    for (const [k, v] of Object.entries(fields)) req.field(k, v);
    return req;
  };

  it("กรอกข้อมูลไม่ครบ → 400", async () => {
    const res = await form(request(app).post("/brands/register"), { owner_name: "" })
      .attach("ebiz_registration", pdf, { filename: "a.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(400);
  });

  it("อีเมลผิดรูปแบบ → 400", async () => {
    const res = await form(request(app).post("/brands/register"), { email: "not-email" })
      .attach("ebiz_registration", pdf, { filename: "a.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(400);
  });

  it("store_url ไม่ใช่ http(s) → 400", async () => {
    const res = await form(request(app).post("/brands/register"), { store_url: "ftp://x.com" })
      .attach("ebiz_registration", pdf, { filename: "a.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(400);
  });

  it("ไม่แนบทะเบียนพาณิชย์ → 400", async () => {
    const res = await form(request(app).post("/brands/register"));
    expect(res.status).toBe(400);
  });

  it("ไฟล์แนบผิดประเภท → 400", async () => {
    const res = await form(request(app).post("/brands/register"))
      .attach("ebiz_registration", Buffer.from("x"), { filename: "a.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
  });

  it("slug ซ้ำ → 409", async () => {
    db.brand.findUnique.mockResolvedValue({ id: "other" } as any);
    const res = await form(request(app).post("/brands/register"))
      .attach("ebiz_registration", pdf, { filename: "a.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(409);
    expect(res.body.field).toBe("slug");
  });

  it("อีเมลซ้ำ (unique constraint) → 409", async () => {
    db.brand.findUnique.mockResolvedValue(null);
    db.brand.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "x", meta: { target: ["email"] } })
    );
    const res = await form(request(app).post("/brands/register"))
      .attach("ebiz_registration", pdf, { filename: "a.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(409);
    expect(res.body.fields).toEqual(["email"]);
  });

  it("สมัครสำเร็จ → 201 สถานะ PENDING, slug จากชื่อร้าน, อีเมลเป็นตัวเล็ก", async () => {
    db.brand.findUnique.mockResolvedValue(null);
    db.brand.create.mockImplementation((async (a: any) => a.data) as any);
    const res = await form(request(app).post("/brands/register"))
      .attach("ebiz_registration", pdf, { filename: "a.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(201);
    const data = db.brand.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ slug: "my-shop", email: "owner@shop.com", status: "PENDING" });
    expect(data.ebiz_registration).toMatch(/^BrandDoc\//);
  });
});

describe("GET /brands/:slug/access", () => {
  it("ไม่ login → 401", async () => {
    expect((await request(app).get("/brands/shop-a/access")).status).toBe(401);
  });

  it("เป็นสมาชิก → authorized + role", async () => {
    const headers = asBrandMember("ADMIN");
    const res = await request(app).get("/brands/shop-a/access").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ authorized: true, role: "ADMIN" });
  });

  it("ร้านรออนุมัติ → 403", async () => {
    const headers = asBrandMember("OWNER", { status: "PENDING" });
    const res = await request(app).get("/brands/shop-a/access").set(headers);
    expect(res.status).toBe(403);
    expect(res.body.status).toBe("PENDING");
  });
});

describe("/brands/:slug/members — กติกา OWNER / ADMIN", () => {
  const member = (role: "OWNER" | "ADMIN", id = "m-target") => ({ id, role, admin_id: `admin-${id}` });

  it("Super Admin เข้าหน้าจัดการสมาชิกของร้านไม่ได้ → 403", async () => {
    const res = await request(app).get("/brands/shop-a/members").set(asSuperAdmin());
    expect(res.status).toBe(403);
  });

  it("GET รายชื่อสมาชิก + role ของคนที่ดูอยู่", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandMember.findMany.mockResolvedValue([
      { id: "m1", role: "OWNER", created_at: new Date(), admin: { id: "a1", name: "O", email: "o@x.com" } },
    ] as any);
    const res = await request(app).get("/brands/shop-a/members").set(headers);
    expect(res.status).toBe(200);
    expect(res.body.currentRole).toBe("ADMIN");
    expect(res.body.members[0]).toMatchObject({ admin_id: "a1", role: "OWNER" });
  });

  it("POST เพิ่มสมาชิก ไม่ส่งอีเมล → 400", async () => {
    const res = await request(app).post("/brands/shop-a/members").set(asBrandMember("OWNER")).send({});
    expect(res.status).toBe(400);
  });

  it("POST เพิ่มสมาชิกที่อยู่แล้ว → 409", async () => {
    const headers = asBrandMember("OWNER");
    db.admin.upsert.mockResolvedValue({ id: "new-admin" } as any);
    db.brandMember.findUnique.mockResolvedValue({ id: "exists" } as any);
    const res = await request(app).post("/brands/shop-a/members").set(headers).send({ email: "x@y.com" });
    expect(res.status).toBe(409);
  });

  it("POST เพิ่มสมาชิกใหม่ → 201 เป็น ADMIN เสมอ, อีเมลเป็นตัวเล็ก", async () => {
    const headers = asBrandMember("OWNER");
    db.admin.upsert.mockResolvedValue({ id: "new-admin" } as any);
    db.brandMember.findUnique.mockResolvedValue(null);
    db.brandMember.create.mockResolvedValue({
      id: "m-new", role: "ADMIN", created_at: new Date(), admin: { id: "new-admin", name: null, email: "x@y.com" },
    } as any);
    const res = await request(app).post("/brands/shop-a/members").set(headers).send({ email: "  X@Y.com " });
    expect(res.status).toBe(201);
    expect(db.admin.upsert.mock.calls[0][0].where).toEqual({ email: "x@y.com" });
    expect(db.brandMember.create.mock.calls[0][0].data.role).toBe("ADMIN");
  });

  it("ADMIN เพิ่มสมาชิกไม่ได้ (ดูได้อย่างเดียว) → 403", async () => {
    const res = await request(app).post("/brands/shop-a/members").set(asBrandMember("ADMIN")).send({ email: "x@y.com" });
    expect(res.status).toBe(403);
    expect(db.brandMember.create).not.toHaveBeenCalled();
  });

  it("ADMIN ลบ ADMIN ไม่ได้ (ดูได้อย่างเดียว) → 403", async () => {
    db.brandMember.findFirst.mockResolvedValue(member("ADMIN") as any);
    const res = await request(app).delete("/brands/shop-a/members/m-target").set(asBrandMember("ADMIN"));
    expect(res.status).toBe(403);
    expect(db.brandMember.delete).not.toHaveBeenCalled();
  });

  it("DELETE ADMIN ลบ OWNER ไม่ได้ → 403", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandMember.findFirst.mockResolvedValue(member("OWNER") as any);
    const res = await request(app).delete("/brands/shop-a/members/m-target").set(headers);
    expect(res.status).toBe(403);
    expect(db.brandMember.delete).not.toHaveBeenCalled();
  });

  it("DELETE OWNER ก็ลบ OWNER ไม่ได้ (ต้อง demote ก่อน) → 403", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue(member("OWNER") as any);
    const res = await request(app).delete("/brands/shop-a/members/m-target").set(headers);
    expect(res.status).toBe(403);
    expect(db.brandMember.delete).not.toHaveBeenCalled();
  });

  it("DELETE OWNER ลบ ADMIN ได้", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue(member("ADMIN") as any);
    const res = await request(app).delete("/brands/shop-a/members/m-target").set(headers);
    expect(res.status).toBe(200);
    expect(db.brandMember.delete).toHaveBeenCalledWith({ where: { id: "m-target" } });
  });

  it("DELETE สมาชิกของร้านอื่น → 404", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue(null);
    const res = await request(app).delete("/brands/shop-a/members/m-other-shop").set(headers);
    expect(res.status).toBe(404);
    expect(db.brandMember.findFirst.mock.calls[0][0]!.where).toEqual({ id: "m-other-shop", brand_id: "brand-1" });
  });

  it("PATCH role ไม่ถูกต้อง → 400", async () => {
    const res = await request(app).patch("/brands/shop-a/members/m-target/role").set(asBrandMember("OWNER")).send({ role: "SUPER" });
    expect(res.status).toBe(400);
  });

  it("PATCH เปลี่ยนเป็น OWNER ตรง ๆ ไม่ได้ (ต้องขอผ่าน Super Admin) → 403", async () => {
    const res = await request(app).patch("/brands/shop-a/members/m-target/role").set(asBrandMember("OWNER")).send({ role: "OWNER" });
    expect(res.status).toBe(403);
  });

  it("PATCH ADMIN demote OWNER ไม่ได้ → 403", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandMember.findFirst.mockResolvedValue(member("OWNER") as any);
    const res = await request(app).patch("/brands/shop-a/members/m-target/role").set(headers).send({ role: "ADMIN" });
    expect(res.status).toBe(403);
  });

  it("PATCH role เดิมอยู่แล้ว → 400", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue(member("ADMIN") as any);
    const res = await request(app).patch("/brands/shop-a/members/m-target/role").set(headers).send({ role: "ADMIN" });
    expect(res.status).toBe(400);
  });

  it("PATCH demote OWNER คนสุดท้าย → 400 (ร้านต้องมี OWNER อย่างน้อย 1)", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue(member("OWNER") as any);
    db.brandMember.count.mockResolvedValue(1);
    const res = await request(app).patch("/brands/shop-a/members/m-target/role").set(headers).send({ role: "ADMIN" });
    expect(res.status).toBe(400);
    expect(db.brandMember.update).not.toHaveBeenCalled();
  });

  it("PATCH OWNER demote OWNER อีกคนได้ เมื่อยังเหลือ OWNER", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue(member("OWNER") as any);
    db.brandMember.count.mockResolvedValue(2);
    db.brandMember.update.mockResolvedValue({
      id: "m-target", role: "ADMIN", created_at: new Date(), admin: { id: "a", name: null, email: "a@x.com" },
    } as any);
    const res = await request(app).patch("/brands/shop-a/members/m-target/role").set(headers).send({ role: "ADMIN" });
    expect(res.status).toBe(200);
    expect(res.body.member.role).toBe("ADMIN");
  });
});

describe("/brands/:slug/members/owner-transfer (ขอโอนความเป็นเจ้าของ)", () => {
  it("GET สถานะคำขอล่าสุด", async () => {
    const headers = asBrandMember("ADMIN");
    db.ownerTransferRequest.findFirst.mockResolvedValue({ id: "req-1", status: "PENDING" } as any);
    const res = await request(app).get("/brands/shop-a/members/owner-transfer").set(headers);
    expect(res.status).toBe(200);
    expect(res.body.request.id).toBe("req-1");
  });

  it("POST ADMIN ยื่นคำขอไม่ได้ → 403", async () => {
    const res = await request(app).post("/brands/shop-a/members/owner-transfer").set(asBrandMember("ADMIN")).send({ email: "n@x.com" });
    expect(res.status).toBe(403);
  });

  it("POST อีเมลไม่ถูกต้อง → 400", async () => {
    const res = await request(app).post("/brands/shop-a/members/owner-transfer").set(asBrandMember("OWNER")).send({ email: "bad" });
    expect(res.status).toBe(400);
  });

  it("POST โอนให้ตัวเอง → 400", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue({ id: "m-owner", admin: { email: "Me@x.com" } } as any);
    const res = await request(app).post("/brands/shop-a/members/owner-transfer").set(headers).send({ email: "me@x.com" });
    expect(res.status).toBe(400);
  });

  it("POST มีคำขอรออยู่แล้ว → 409", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue({ id: "m-owner", admin: { email: "me@x.com" } } as any);
    db.ownerTransferRequest.findFirst.mockResolvedValue({ id: "req-1" } as any);
    const res = await request(app).post("/brands/shop-a/members/owner-transfer").set(headers).send({ email: "new@x.com" });
    expect(res.status).toBe(409);
  });

  it("POST สำเร็จ → 201 สถานะ PENDING", async () => {
    const headers = asBrandMember("OWNER");
    db.brandMember.findFirst.mockResolvedValue({ id: "m-owner", admin: { email: "me@x.com" } } as any);
    db.ownerTransferRequest.findFirst.mockResolvedValue(null);
    db.ownerTransferRequest.create.mockImplementation((async (a: any) => a.data) as any);
    const res = await request(app).post("/brands/shop-a/members/owner-transfer").set(headers).send({ email: "New@X.com" });
    expect(res.status).toBe(201);
    expect(res.body.request).toMatchObject({ new_owner_email: "new@x.com", status: "PENDING", requested_by: shopAdmin.id });
  });
});

describe("/brands/:slug (ตั้งค่าร้าน)", () => {
  const settings = { id: "brand-1", brand_name: "Shop A", slug: "shop-a", logo_key: null };

  it("GET → ข้อมูลร้าน", async () => {
    const headers = asBrandMember("ADMIN");
    db.brand.findUnique.mockResolvedValueOnce(settings as any);
    const res = await request(app).get("/brands/shop-a").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ brand_name: "Shop A", logo_url: null });
  });

  it("PATCH ไม่มีอะไรให้แก้ → 400", async () => {
    const res = await request(app).patch("/brands/shop-a").set(asBrandMember("OWNER")).send({});
    expect(res.status).toBe(400);
  });

  it("PATCH ชื่อร้านว่าง → 400", async () => {
    const res = await request(app).patch("/brands/shop-a").set(asBrandMember("OWNER")).send({ brand_name: "  " });
    expect(res.status).toBe(400);
  });

  it("PATCH ลิงก์ Facebook ไม่ใช่ URL → 400", async () => {
    const res = await request(app).patch("/brands/shop-a").set(asBrandMember("OWNER")).send({ facebook_url: "fb.com/x" });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("facebook_url");
  });

  it("PATCH ลิงก์ Facebook เป็นโดเมนอื่น → 400", async () => {
    const res = await request(app).patch("/brands/shop-a").set(asBrandMember("OWNER")).send({ facebook_url: "https://evil.com/shop" });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("facebook_url");
  });

  it("PATCH ลิงก์ Instagram เป็นโดเมนอื่น → 400", async () => {
    const res = await request(app).patch("/brands/shop-a").set(asBrandMember("OWNER")).send({ instagram_url: "https://facebook.com/x" });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("instagram_url");
  });

  it("PATCH LINE ID มีอักขระแปลก → 400", async () => {
    const res = await request(app).patch("/brands/shop-a").set(asBrandMember("OWNER")).send({ line_id: "https://evil.com" });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("line_id");
  });

  it("PATCH ADMIN เปลี่ยนเว็บไซต์ร้านไม่ได้ → 403", async () => {
    const headers = asBrandMember("ADMIN");
    db.brand.findUnique.mockResolvedValueOnce({ store_url: "https://old.com" } as any);
    const res = await request(app).patch("/brands/shop-a").set(headers).send({ store_url: "https://new.com" });
    expect(res.status).toBe(403);
    expect(res.body.field).toBe("store_url");
  });

  it("PATCH OWNER ใส่เว็บไซต์ที่ไม่ใช่ http(s) → 400", async () => {
    const headers = asBrandMember("OWNER");
    db.brand.findUnique.mockResolvedValueOnce({ store_url: "https://old.com" } as any);
    const res = await request(app).patch("/brands/shop-a").set(headers).send({ store_url: "javascript:alert(1)" });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("store_url");
  });

  it("PATCH ชื่อร้านซ้ำกับร้านอื่น → 409", async () => {
    const headers = asBrandMember("OWNER");
    db.brand.findFirst.mockResolvedValue({ id: "other" } as any);
    const res = await request(app).patch("/brands/shop-a").set(headers).send({ brand_name: "Taken" });
    expect(res.status).toBe(409);
  });

  it("PATCH แก้ข้อมูล + อัปโหลดโลโก้ใหม่ → ลบโลโก้เก่า", async () => {
    const headers = asBrandMember("OWNER");
    db.brand.findFirst.mockResolvedValue(null);
    db.brand.findUnique
      .mockResolvedValueOnce({ logo_key: "brand-logos/brand-1/old.png" } as any)
      .mockResolvedValueOnce({ ...settings, logo_key: "brand-logos/brand-1/new.png" } as any);
    const { s3 } = await import("../../src/middlewares/upload");
    (s3.send as any).mockResolvedValue({});

    const res = await request(app)
      .patch("/brands/shop-a")
      .set(headers)
      .field("phone_number", " 0812345678 ")
      .attach("logo", tinyPng, { filename: "logo.png", contentType: "image/png" });

    expect(res.status).toBe(200);
    const data = db.brand.update.mock.calls[0][0].data as any;
    expect(data.phone_number).toBe("0812345678");
    expect(data.logo_key).toMatch(/^brand-logos\/brand-1\//);
    const deleted = (s3.send as any).mock.calls.map((c: any) => c[0].input?.Key);
    expect(deleted).toContain("brand-logos/brand-1/old.png");
  });
});

describe("GET /brands/size-chart-templates, /brands/product-options", () => {
  it("ไม่ login → 401", async () => {
    expect((await request(app).get("/brands/product-options")).status).toBe(401);
  });

  it("login แล้ว → 200", async () => {
    const headers = asShopAdmin();
    db.productOption.findMany.mockResolvedValue([] as any);
    db.sizeChartTemplate?.findMany?.mockResolvedValue([] as any);
    const res = await request(app).get("/brands/product-options").set(headers);
    expect(res.status).toBe(200);
  });

  it("size-chart-templates กรองเพศ (รวม UNISEX) และหมวด", async () => {
    const headers = asShopAdmin();
    db.sizeChartTemplate.findMany.mockResolvedValue([{ id: "t1" }] as any);
    const res = await request(app).get("/brands/size-chart-templates?gender=MALE&category=top").set(headers);
    expect(res.status).toBe(200);
    expect(res.body.templates).toHaveLength(1);
    expect(db.sizeChartTemplate.findMany.mock.calls[0][0]!.where).toEqual({
      gender: { in: ["MALE", "UNISEX"] }, OR: [{ category: "top" }, { category: null }],
    });
  });

  it("size-chart-templates เพศไม่รู้จัก → ไม่กรอง, DB ล่ม → 500", async () => {
    const headers = asShopAdmin();
    db.sizeChartTemplate.findMany.mockResolvedValueOnce([] as any);
    await request(app).get("/brands/size-chart-templates?gender=KID").set(headers);
    expect(db.sizeChartTemplate.findMany.mock.calls[0][0]!.where).toEqual({});
    db.sizeChartTemplate.findMany.mockRejectedValueOnce(new Error("down"));
    expect((await request(app).get("/brands/size-chart-templates").set(headers)).status).toBe(500);
  });
});

void vi;
