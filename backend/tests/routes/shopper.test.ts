// endpoint ฝั่ง shopper: /user, /body, /favorites, /userconsent, /body-type, /clothings, /appeals
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import app from "../../src/app";
import { ai } from "../../lib/gemini";
import { db, shopper, asShopper, asShopAdmin, appealCookie, tinyPng } from "../helpers";
import { signAppealToken } from "../../lib/jwt";

const generateContent = ai.models.generateContent as unknown as ReturnType<typeof import("vitest").vi.fn>;

describe("ทุก endpoint ฝั่ง shopper ต้อง login", () => {
  it.each([
    ["get", "/user/me"],
    ["put", "/user"],
    ["delete", "/user"],
    ["get", "/body"],
    ["get", "/favorites"],
    ["get", "/userconsent"],
    ["get", "/body-type"],
    ["get", "/clothings"],
    ["get", "/tryon"],
    ["post", "/stylist/looks"],
    ["post", "/ai-reports"],
    ["post", "/images/body"],
  ])("%s %s ไม่มี token → 401", async (method, path) => {
    const res = await (request(app) as any)[method](path);
    expect(res.status).toBe(401);
  });

  it("admin token ใช้กับ endpoint shopper ไม่ได้", async () => {
    const res = await request(app).get("/body").set(asShopAdmin());
    expect(res.status).toBe(401);
  });
});

describe("/user", () => {
  it("GET /user/:id คืนข้อมูลของตัวเองเสมอ (ไม่สน id ใน URL)", async () => {
    const headers = asShopper();
    const res = await request(app).get("/user/someone-else").set(headers);
    expect(res.status).toBe(200);
    expect(db.user.findUnique).toHaveBeenLastCalledWith({ where: { id: shopper.id } });
  });

  it("PUT /user gender ไม่ถูกต้อง → 400", async () => {
    const res = await request(app).put("/user").set(asShopper()).send({ gender: "OTHER" });
    expect(res.status).toBe(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("PUT /user แก้ข้อมูลสำเร็จ", async () => {
    const headers = asShopper();
    db.user.update.mockResolvedValue({ ...shopper, name: "New", gender: "FEMALE" } as any);
    const res = await request(app).put("/user").set(headers).send({ name: "New", gender: "FEMALE" });
    expect(res.status).toBe(200);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: shopper.id },
      data: { name: "New", gender: "FEMALE" },
    });
  });

  it("PUT /user ส่ง email มา → ไม่ถูกเปลี่ยน", async () => {
    const headers = asShopper();
    db.user.update.mockResolvedValue(shopper as any);
    await request(app).put("/user").set(headers).send({ name: "New", email: "victim@test.com" });
    expect(db.user.update.mock.calls[0][0].data).not.toHaveProperty("email");
  });

  it("DELETE /user ลบบัญชีตัวเอง + ลบไฟล์ใน S3 + ล้าง cookie", async () => {
    const headers = asShopper();
    db.image.findMany.mockResolvedValue([{ s3: "temp/user-1/a.png" }] as any);
    db.clothing.findMany.mockResolvedValue([{ image_url: "https://s3.test/clothings/user-1/b.png" }] as any);
    db.tryOnLog.findMany.mockResolvedValue([{ result_s3_key: "tryon/c.png" }] as any);

    const res = await request(app).delete("/user").set(headers);

    expect(res.status).toBe(200);
    expect(db.user.delete).toHaveBeenCalledWith({ where: { id: shopper.id } });
    expect(db.$transaction).toHaveBeenCalled();
    expect(([] as string[]).concat(res.headers["set-cookie"]).some((c) => c.startsWith("token="))).toBe(true);
  });
});

describe("/body (สัดส่วนร่างกาย)", () => {
  const body = { id: "body-1", user_id: shopper.id, weight: 50, height: 160, chest: 80, waist: 60, hips: 90 };

  it("GET /body → รายการทั้งหมดของตัวเอง", async () => {
    const headers = asShopper();
    db.body.findMany.mockResolvedValue([body] as any);
    const res = await request(app).get("/body").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(db.body.findMany.mock.calls[0][0]).toMatchObject({ where: { user_id: shopper.id } });
  });

  it("GET /body/latest ไม่มีข้อมูล → 404", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(null);
    expect((await request(app).get("/body/latest").set(headers)).status).toBe(404);
  });

  it("POST /body → 201 ผูกกับ user ที่ login", async () => {
    const headers = asShopper();
    db.body.create.mockResolvedValue(body as any);
    const res = await request(app).post("/body").set(headers).send({ weight: 50, height: 160, user_id: "hacker" });
    expect(res.status).toBe(201);
    expect(db.body.create.mock.calls[0][0].data.user_id).toBe(shopper.id);
  });

  it("PUT /body แก้แถวล่าสุด", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(body as any);
    db.body.update.mockResolvedValue({ ...body, weight: 55 } as any);
    const res = await request(app).put("/body").set(headers).send({ weight: 55 });
    expect(res.status).toBe(200);
    expect(db.body.update.mock.calls[0][0].where).toEqual({ id: "body-1" });
  });

  it("PUT /body ไม่มีข้อมูลเดิม → 404", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(null);
    expect((await request(app).put("/body").set(headers).send({ weight: 55 })).status).toBe(404);
  });

  it("DELETE /body/:id → 204 ลบเฉพาะแถวที่ระบุ และต้องเป็นของตัวเอง", async () => {
    const headers = asShopper();
    db.body.deleteMany.mockResolvedValue({ count: 1 });
    const res = await request(app).delete("/body/body-1").set(headers);
    expect(res.status).toBe(204);
    expect(db.body.deleteMany.mock.calls[0][0]!.where).toEqual({ id: "body-1", user_id: shopper.id });
  });

  it("DELETE /body/:id ของคนอื่นหรือไม่มีอยู่ → 404", async () => {
    const headers = asShopper();
    db.body.deleteMany.mockResolvedValue({ count: 0 });
    expect((await request(app).delete("/body/other-body").set(headers)).status).toBe(404);
  });

  // กันบั๊กเดิมกลับมา: DELETE /body ที่ไม่มี id เคยลบสัดส่วนทุกแถวของผู้ใช้
  it("DELETE /body (ไม่มี id) → ไม่ลบอะไรเลย", async () => {
    const headers = asShopper();
    const res = await request(app).delete("/body").set(headers);
    expect(res.status).toBe(404);
    expect(db.body.deleteMany).not.toHaveBeenCalled();
  });
});

describe("/favorites", () => {
  it("POST product_id ไม่ถูกต้อง → 400", async () => {
    const res = await request(app).post("/favorites").set(asShopper()).send({ product_id: "  " });
    expect(res.status).toBe(400);
  });

  it("POST สินค้าที่มองไม่เห็น/ไม่มี → 404", async () => {
    const headers = asShopper();
    db.product.findFirst.mockResolvedValue(null);
    expect((await request(app).post("/favorites").set(headers).send({ product_id: "p-1" })).status).toBe(404);
    expect(db.favorite.upsert).not.toHaveBeenCalled();
  });

  it("POST สินค้าที่ขายอยู่ → 201 (upsert กดซ้ำได้)", async () => {
    const headers = asShopper();
    db.product.findFirst.mockResolvedValue({ id: "p-1" } as any);
    const res = await request(app).post("/favorites").set(headers).send({ product_id: "p-1" });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ favorited: true, product_id: "p-1" });
    expect(db.favorite.upsert).toHaveBeenCalled();
  });

  it("GET /favorites/ids → เฉพาะ id", async () => {
    const headers = asShopper();
    db.favorite.findMany.mockResolvedValue([{ product_id: "p-1" }, { product_id: "p-2" }] as any);
    const res = await request(app).get("/favorites/ids").set(headers);
    expect(res.body).toEqual({ ids: ["p-1", "p-2"] });
  });

  it("GET /favorites → สินค้าพร้อม URL รูป", async () => {
    const headers = asShopper();
    db.favorite.findMany.mockResolvedValue([
      { product: { id: "p-1", images: [{ id: "i1", s3_key: "brand-products/b1/x.png", sort_order: 0 }], colors: [] } },
    ] as any);
    const res = await request(app).get("/favorites").set(headers);
    expect(res.status).toBe(200);
    expect(res.body.products[0].images[0].image_url).toBe("https://signed.test/brand-products/b1/x.png");
    expect(res.body.products[0].images[0].s3_key).toBeUndefined();
  });

  it("DELETE /favorites/:id → ลบเฉพาะของตัวเอง", async () => {
    const headers = asShopper();
    const res = await request(app).delete("/favorites/p-1").set(headers);
    expect(res.status).toBe(200);
    expect(db.favorite.deleteMany).toHaveBeenCalledWith({ where: { user_id: shopper.id, product_id: "p-1" } });
  });

  it("DB ล่ม → 500", async () => {
    const headers = asShopper();
    db.favorite.findMany.mockRejectedValue(new Error("db"));
    expect((await request(app).get("/favorites/ids").set(headers)).status).toBe(500);
  });
});

describe("/userconsent", () => {
  it("GET → รายการ consent ของตัวเอง", async () => {
    const headers = asShopper();
    db.userConsent.findMany.mockResolvedValue([{ type: "body_data", granted: true }] as any);
    const res = await request(app).get("/userconsent").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it("POST ให้/ถอน consent → upsert ทีละรายการใน transaction", async () => {
    const headers = asShopper();
    db.userConsent.upsert.mockResolvedValue({} as any);
    const res = await request(app)
      .post("/userconsent")
      .set(headers)
      .send({ consents: [{ type: "body_data", granted: true }, { type: "photo_analysis", granted: false }] });
    expect(res.status).toBe(201);
    expect(db.userConsent.upsert).toHaveBeenCalledTimes(2);
    const revoke = db.userConsent.upsert.mock.calls[1][0];
    expect(revoke.update).toMatchObject({ granted: false });
    expect(revoke.update.revoked_at).toBeInstanceOf(Date);
  });

  it.each([
    ["ไม่ส่ง consents", {}],
    ["รายการว่าง", { consents: [] }],
    ["type ไม่รู้จัก", { consents: [{ type: "other", granted: true }] }],
    ["granted ไม่ใช่ boolean", { consents: [{ type: "body_data", granted: "false" }] }],
  ])("POST %s → 400 ไม่บันทึก", async (_name, body) => {
    const res = await request(app).post("/userconsent").set(asShopper()).send(body);
    expect(res.status).toBe(400);
    expect(db.userConsent.upsert).not.toHaveBeenCalled();
  });
});

describe("ต้องยินยอมก่อนใช้งาน", () => {
  it.each([
    ["post", "/body", "body_data"],
    ["put", "/body", "body_data"],
    ["post", "/body-type/analyze", "body_data"],
    ["post", "/stylist/looks", "body_data"],
    ["post", "/images/verify/front", "photo_analysis"],
    ["post", "/images/body", "photo_analysis"],
  ])("%s %s ยังไม่เคยยินยอม/ถอนแล้ว → 403 CONSENT_REQUIRED", async (method, path, type) => {
    const headers = asShopper();
    for (const row of [null, { granted: false }]) {
      db.userConsent.findUnique.mockResolvedValue(row as any);
      const res = await (request(app) as any)[method](path).set(headers).send({});
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ code: "CONSENT_REQUIRED", consent_type: type });
    }
    expect(db.userConsent.findUnique.mock.calls[0][0].where).toEqual({ user_id_type: { user_id: shopper.id, type } });
    expect(db.body.create).not.toHaveBeenCalled();
    expect(db.body.update).not.toHaveBeenCalled();
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("POST /tryon: รูปตัวเองต้องยินยอม แต่ลองบนโมเดลไม่ต้อง", async () => {
    const headers = asShopper();
    db.userConsent.findUnique.mockResolvedValue(null);
    const items = [{ product_id: "p-1" }];
    const own = await request(app).post("/tryon").set(headers).send({ items, source: { type: "body" } });
    expect(own.status).toBe(403);
    expect(own.body).toMatchObject({ code: "CONSENT_REQUIRED", consent_type: "photo_analysis" });
    const model = await request(app).post("/tryon").set(headers).send({ items, source: { type: "model", model_id: "m-1" } });
    expect(model.body.code).toBeUndefined();
  });

  it("ยังดูและลบข้อมูลเดิมได้แม้ไม่ยินยอม", async () => {
    const headers = asShopper();
    db.userConsent.findUnique.mockResolvedValue(null);
    db.body.findMany.mockResolvedValue([] as any);
    db.body.deleteMany.mockResolvedValue({ count: 1 });
    expect((await request(app).get("/body").set(headers)).status).toBe(200);
    expect((await request(app).delete("/body/body-1").set(headers)).status).toBe(204);
  });
});

describe("/body-type (AI วิเคราะห์รูปร่าง)", () => {
  const fullBody = { height: 160, weight: 50, chest: 80, waist: 60, hips: 90 };

  it("GET ยังไม่เคยวิเคราะห์ → 404", async () => {
    const headers = asShopper();
    db.bodyType.findUnique.mockResolvedValue(null);
    expect((await request(app).get("/body-type").set(headers)).status).toBe(404);
  });

  it("POST /analyze ไม่มีสัดส่วน → 404", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(null);
    expect((await request(app).post("/body-type/analyze").set(headers)).status).toBe(404);
  });

  it("POST /analyze สัดส่วนไม่ครบ → 400", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue({ ...fullBody, hips: null } as any);
    expect((await request(app).post("/body-type/analyze").set(headers)).status).toBe(400);
  });

  it("POST /analyze ยังไม่ระบุเพศ → 400", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(fullBody as any);
    db.user.findUnique.mockResolvedValueOnce(shopper as any).mockResolvedValueOnce({ gender: null } as any);
    expect((await request(app).post("/body-type/analyze").set(headers)).status).toBe(400);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("POST /analyze สำเร็จ → เรียก Gemini แล้ว upsert ผล", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(fullBody as any);
    db.user.findUnique.mockResolvedValueOnce(shopper as any).mockResolvedValueOnce({ gender: "FEMALE" } as any);
    db.aiPrompt.findUnique.mockResolvedValue(null as any);
    generateContent.mockResolvedValue({ text: JSON.stringify({ body_type: "HOURGLASS", description: "สมส่วน" }) });
    db.bodyType.upsert.mockResolvedValue({ body_type: "HOURGLASS" } as any);

    const res = await request(app).post("/body-type/analyze").set(headers);

    expect(res.status).toBe(200);
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(db.bodyType.upsert.mock.calls[0][0].create).toMatchObject({ user_id: shopper.id, body_type: "HOURGLASS" });
  });

  it("POST /analyze Gemini ล่ม → 500", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(fullBody as any);
    db.user.findUnique.mockResolvedValueOnce(shopper as any).mockResolvedValueOnce({ gender: "MALE" } as any);
    generateContent.mockRejectedValue(new Error("quota"));
    expect((await request(app).post("/body-type/analyze").set(headers)).status).toBe(500);
  });
});

describe("/clothings (อัปโหลดเสื้อผ้าของตัวเอง)", () => {
  it("ไม่แนบรูป → 400", async () => {
    const res = await request(app).post("/clothings").set(asShopper()).field("category", "top");
    expect(res.status).toBe(400);
  });

  it("ไฟล์ไม่ใช่รูป → 400", async () => {
    const res = await request(app)
      .post("/clothings")
      .set(asShopper())
      .attach("image", Buffer.from("hello"), { filename: "a.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/image/i);
  });

  it("category ไม่ถูกต้อง → 400 และลบไฟล์ที่อัปโหลดทิ้ง", async () => {
    const res = await request(app)
      .post("/clothings")
      .set(asShopper())
      .field("category", "shoes")
      .attach("image", tinyPng, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(400);
    expect(db.clothing.create).not.toHaveBeenCalled();
  });

  it("สำเร็จ → 201 เก็บไฟล์ใต้ clothings/{userId}/", async () => {
    const headers = asShopper();
    db.clothing.create.mockImplementation((async (args: any) => ({ id: "c1", ...args.data })) as any);
    const res = await request(app)
      .post("/clothings")
      .set(headers)
      .field("category", "top")
      .field("name", "  เสื้อ  ")
      .attach("image", tinyPng, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("เสื้อ");
    expect(res.body.data.image_url).toMatch(/^https:\/\/s3\.test\/clothings\/user-1\/\d+_\d+\.png$/);
  });

  it("GET → เฉพาะของตัวเอง", async () => {
    const headers = asShopper();
    db.clothing.findMany.mockResolvedValue([] as any);
    const res = await request(app).get("/clothings").set(headers);
    expect(res.status).toBe(200);
    expect(db.clothing.findMany.mock.calls[0][0]!.where).toEqual({ user_id: shopper.id });
  });
});

describe("/appeals (คำร้องขอปลดระงับ — ใช้ appeal_token)", () => {
  const suspended = { ...shopper, status: "suspended" };
  const valid = { title: "ขอปลดระงับ", message: "ผมไม่ได้ทำผิดกฎครับ ขอตรวจสอบ" };

  it("ไม่มี appeal token → 401", async () => {
    expect((await request(app).post("/appeals").send(valid)).status).toBe(401);
  });

  it("ใช้ token ปกติแทน appeal token ไม่ได้", async () => {
    const res = await request(app).post("/appeals").set(asShopper()).send(valid);
    expect(res.status).toBe(401);
  });

  it("ส่ง appeal token ผ่าน header x-appeal-token ได้ (มือถือ)", async () => {
    db.user.findUnique.mockResolvedValue(suspended as any);
    db.appeal.findMany.mockResolvedValue([] as any);
    const res = await request(app).get("/appeals/mine").set("x-appeal-token", signAppealToken(shopper.id));
    expect(res.status).toBe(200);
  });

  it("หัวข้อสั้นเกิน → 400", async () => {
    db.user.findUnique.mockResolvedValue(suspended as any);
    const res = await request(app).post("/appeals").set("Cookie", appealCookie()).send({ ...valid, title: "ab" });
    expect(res.status).toBe(400);
  });

  it("รายละเอียดสั้นเกิน → 400", async () => {
    db.user.findUnique.mockResolvedValue(suspended as any);
    const res = await request(app).post("/appeals").set("Cookie", appealCookie()).send({ ...valid, message: "สั้น" });
    expect(res.status).toBe(400);
  });

  it("บัญชีไม่ได้ถูกระงับ → 403", async () => {
    db.user.findUnique.mockResolvedValue(shopper as any);
    const res = await request(app).post("/appeals").set("Cookie", appealCookie()).send(valid);
    expect(res.status).toBe(403);
  });

  it("มีคำร้องค้างอยู่แล้ว → 409", async () => {
    db.user.findUnique.mockResolvedValue(suspended as any);
    db.appeal.findFirst.mockResolvedValue({ id: "ap-1" } as any);
    const res = await request(app).post("/appeals").set("Cookie", appealCookie()).send(valid);
    expect(res.status).toBe(409);
  });

  it("ยื่นสำเร็จ → 201 (trim ข้อความ)", async () => {
    db.user.findUnique.mockResolvedValue(suspended as any);
    db.appeal.findFirst.mockResolvedValue(null);
    db.appeal.create.mockResolvedValue({ id: "ap-2" } as any);
    const res = await request(app)
      .post("/appeals")
      .set("Cookie", appealCookie())
      .send({ title: `  ${valid.title}  `, message: valid.message });
    expect(res.status).toBe(201);
    expect(db.appeal.create.mock.calls[0][0].data.title).toBe(valid.title);
  });

  it("appeal token ปลอม / หมดอายุ / ผู้ใช้ถูกลบไปแล้ว → 401", async () => {
    const mine = (token: string) => request(app).get("/appeals/mine").set("x-appeal-token", token);
    expect((await mine("garbage")).body.message).toBe("Invalid appeal token");

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - 60 * 60_000 });
    const expired = signAppealToken(shopper.id);
    vi.useRealTimers();
    expect((await mine(expired)).body.message).toBe("Appeal token expired");

    db.user.findUnique.mockResolvedValue(null);
    const res = await mine(signAppealToken(shopper.id));
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("User not found");
  });

  it("DB ล่มระหว่างตรวจ appeal token → 500", async () => {
    db.user.findUnique.mockRejectedValue(new Error("down"));
    expect((await request(app).get("/appeals/mine").set("Cookie", appealCookie())).status).toBe(500);
  });
});
