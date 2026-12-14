// endpoint ฝั่ง shopper ที่เกี่ยวกับ AI / รูป: /tryon, /stylist, /ai-reports, /images และ public routes
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import app from "../../src/app";
import { ai } from "../../lib/gemini";
import { s3 } from "../../src/middlewares/upload";
import { db, shopper, asShopper, tinyPng } from "../helpers";

const generateContent = ai.models.generateContent as unknown as ReturnType<typeof vi.fn>;
const s3Send = s3.send as unknown as ReturnType<typeof vi.fn>;

describe("/tryon", () => {
  it("POST view ไม่ถูกต้อง → 400", async () => {
    const res = await request(app).post("/tryon").set(asShopper()).send({ view: "top", items: [{ product_id: "p1" }] });
    expect(res.status).toBe(400);
  });

  it("POST items ผิดรูปแบบ → 400", async () => {
    const res = await request(app).post("/tryon").set(asShopper()).send({ items: [{ id: "p1" }] });
    expect(res.status).toBe(400);
  });

  it("POST เกิน 4 ชิ้น → 400", async () => {
    const items = Array.from({ length: 5 }, (_, i) => ({ product_id: `p${i}` }));
    const res = await request(app).post("/tryon").set(asShopper()).send({ items });
    expect(res.status).toBe(400);
  });

  it("POST ยังไม่มีรูปร่างของตัวเอง → 422", async () => {
    const headers = asShopper();
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.body.findFirst.mockResolvedValue({ images: [] } as any);
    db.product.findFirst.mockResolvedValue({
      id: "p1", name: "เสื้อ", brand_id: "b1", colors: [], images: [{ s3_key: "k", piece: null, color_id: null }],
    } as any);
    const res = await request(app).post("/tryon").set(headers).send({ items: [{ product_id: "p1" }] });
    expect(res.status).toBe(422);
  });

  it("POST เลือกโมเดลที่ไม่มีอยู่ → 404", async () => {
    const headers = asShopper();
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.model.findFirst.mockResolvedValue(null);
    db.product.findFirst.mockResolvedValue({
      id: "p1", name: "เสื้อ", brand_id: "b1", colors: [], images: [{ s3_key: "k", piece: null, color_id: null }],
    } as any);
    const res = await request(app)
      .post("/tryon")
      .set(headers)
      .send({ items: [{ product_id: "p1" }], source: { type: "model", model_id: "m-x" } });
    expect(res.status).toBe(404);
  });

  it("POST ชุดเดิมที่เคยสร้างแล้ว → ได้ผลจาก cache ทันที (202 SUCCESS) ไม่นับโควตา", async () => {
    const headers = asShopper();
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.body.findFirst.mockResolvedValue({ images: [{ s3: "body-images/user-1/front.jpg" }] } as any);
    db.product.findFirst.mockResolvedValue({
      id: "p1", name: "เสื้อ", brand_id: "b1", colors: [], images: [{ s3_key: "brand-products/b1/a.png", piece: "SET", color_id: null }],
    } as any);
    db.tryOnLog.findFirst.mockResolvedValue({ id: "old", model: "fal", result_s3_key: "tryon/old.jpg" } as any);
    db.tryOnLog.create.mockImplementation((async (a: any) => ({ id: "new", ...a.data })) as any);

    const res = await request(app).post("/tryon").set(headers).send({ items: [{ product_id: "p1" }] });

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ id: "new", status: "SUCCESS" });
    expect(db.tryOnLog.create.mock.calls[0][0].data).toMatchObject({ provider: "cache", cost: 0 });
    expect(db.tryOnLog.count).not.toHaveBeenCalled();
  });

  it("POST มีงานค้าง 2 งาน → 429", async () => {
    const headers = asShopper();
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.body.findFirst.mockResolvedValue({ images: [{ s3: "body.jpg" }] } as any);
    db.product.findFirst.mockResolvedValue({
      id: "p1", name: "เสื้อ", brand_id: "b1", colors: [], images: [{ s3_key: "a.png", piece: null, color_id: null }],
    } as any);
    db.tryOnLog.findFirst.mockResolvedValue(null);
    db.tryOnLog.count.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    const res = await request(app).post("/tryon").set(headers).send({ items: [{ product_id: "p1" }] });
    expect(res.status).toBe(429);
  });

  it("POST ใช้ครบโควตารายวัน → 429", async () => {
    const headers = asShopper();
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.body.findFirst.mockResolvedValue({ images: [{ s3: "body.jpg" }] } as any);
    db.product.findFirst.mockResolvedValue({
      id: "p1", name: "เสื้อ", brand_id: "b1", colors: [], images: [{ s3_key: "a.png", piece: null, color_id: null }],
    } as any);
    db.tryOnLog.findFirst.mockResolvedValue(null);
    db.tryOnLog.count.mockResolvedValueOnce(0).mockResolvedValueOnce(30);
    const res = await request(app).post("/tryon").set(headers).send({ items: [{ product_id: "p1" }] });
    expect(res.status).toBe(429);
    expect(db.tryOnLog.create).not.toHaveBeenCalled();
  });

  it("GET /tryon/:id ของคนอื่น → 404", async () => {
    const headers = asShopper();
    db.tryOnLog.findFirst.mockResolvedValue(null);
    const res = await request(app).get("/tryon/log-x").set(headers);
    expect(res.status).toBe(404);
    expect(db.tryOnLog.findFirst.mock.calls[0][0]!.where).toEqual({ id: "log-x", user_id: shopper.id });
  });

  it("GET /tryon/:id → สถานะ + URL รูป", async () => {
    const headers = asShopper();
    db.tryOnLog.findFirst.mockResolvedValue({
      id: "l1", status: "SUCCESS", error_code: null, view: "FRONT", result_s3_key: "tryon/x.jpg", created_at: new Date(),
    } as any);
    const res = await request(app).get("/tryon/l1").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "SUCCESS", view: "front", image_url: "https://signed.test/tryon/x.jpg" });
  });

  it("GET /tryon → ประวัติเฉพาะที่สำเร็จ", async () => {
    const headers = asShopper();
    db.tryOnLog.findMany.mockResolvedValue([] as any);
    const res = await request(app).get("/tryon").set(headers);
    expect(res.status).toBe(200);
    expect(db.tryOnLog.findMany.mock.calls[0][0]!.where).toEqual({ user_id: shopper.id, status: "SUCCESS" });
  });

  it("GET /tryon/:id → reportable เฉพาะภาพวันนี้ที่ไม่ใช่ cache และยังไม่เคยรายงาน", async () => {
    const base = { id: "l1", status: "SUCCESS", error_code: null, view: "FRONT", result_s3_key: "tryon/x.jpg", provider: "fal", refunded_at: null };
    const get = async (extra: object) => {
      db.tryOnLog.findFirst.mockResolvedValue({ ...base, created_at: new Date(), ...extra } as any);
      return (await request(app).get("/tryon/l1").set(asShopper())).body;
    };
    expect(await get({})).toMatchObject({ reported: false, reportable: true });
    expect(await get({ provider: "cache" })).toMatchObject({ reportable: false });
    expect(await get({ created_at: new Date(Date.now() - 2 * 86400_000) })).toMatchObject({ reportable: false });
    expect(await get({ _count: { aiReports: 1 } })).toMatchObject({ reported: true, reportable: false });
  });

  it("GET /tryon/reportable → เฉพาะภาพวันนี้ที่ยังไม่คืนโควตาและไม่ใช่ cache", async () => {
    db.tryOnLog.findMany.mockResolvedValue([{ id: "l1", result_s3_key: "tryon/x.jpg", created_at: new Date() }] as any);
    const res = await request(app).get("/tryon/reportable").set(asShopper());
    expect(res.status).toBe(200);
    expect(res.body).toEqual([expect.objectContaining({ id: "l1", image_url: "https://signed.test/tryon/x.jpg" })]);
    expect(Object.keys(res.body[0]).sort()).toEqual(["created_at", "id", "image_url"]);
    expect(db.tryOnLog.findMany.mock.calls[0][0]!.where).toMatchObject({
      user_id: shopper.id, status: "SUCCESS", refunded_at: null, aiReports: { none: {} }, OR: [{ provider: null }, { provider: { not: "cache" } }],
    });
  });

  it("GET /tryon/:id/download → ส่งไฟล์เป็น attachment", async () => {
    const { Readable } = await import("stream");
    const headers = asShopper();
    db.tryOnLog.findFirst.mockResolvedValue({ id: "l1", result_s3_key: "tryon/x.jpg" } as any);
    s3Send.mockResolvedValue({ Body: Readable.from([tinyPng]), ContentType: "image/jpeg" });
    const res = await request(app).get("/tryon/l1/download").set(headers);
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toBe('attachment; filename="tryon-l1.png"');
  });

  it("GET /tryon/:id/download ยังไม่สำเร็จ → 404", async () => {
    const headers = asShopper();
    db.tryOnLog.findFirst.mockResolvedValue(null);
    expect((await request(app).get("/tryon/l1/download").set(headers)).status).toBe(404);
  });

  it("GET /quota → โควตาคงเหลือของตัวเอง", async () => {
    const headers = asShopper({ ...shopper, tryon_unlimited: false, daily_limit_override: 5 });
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.tryOnLog.count.mockResolvedValue(2);
    const res = await request(app).get("/tryon/quota").set(headers);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ unlimited: false, limit: 5, used: 2, remaining: 3 });
    expect(db.tryOnLog.count.mock.calls[0][0]!.where).toMatchObject({ user_id: shopper.id });
  });

  it("GET /quota DB ล่ม → 500", async () => {
    const headers = asShopper();
    db.aiConfig.findUnique.mockRejectedValue(new Error("down"));
    expect((await request(app).get("/tryon/quota").set(headers)).status).toBe(500);
  });
});

describe("/stylist/looks (AI Mix & Match)", () => {
  it("ไม่ส่ง occasion → 400", async () => {
    expect((await request(app).post("/stylist/looks").set(asShopper()).send({})).status).toBe(400);
  });

  it("brand_id ไม่ใช่ string → 400", async () => {
    const res = await request(app).post("/stylist/looks").set(asShopper()).send({ occasion: "เดท", brand_id: 5 });
    expect(res.status).toBe(400);
  });

  it("occasion ไม่อยู่ในรายการ → 400", async () => {
    const res = await request(app).post("/stylist/looks").set(asShopper()).send({ occasion: "ไปวัด" });
    expect(res.status).toBe(400);
  });

  it("ยังไม่วิเคราะห์รูปร่าง → 400", async () => {
    const headers = asShopper();
    db.bodyType.findUnique.mockResolvedValue(null);
    const res = await request(app).post("/stylist/looks").set(headers).send({ occasion: "เดท" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/วิเคราะห์รูปร่าง/);
  });

  it("ขอลุคใหม่ (เรียก AI) เกิน 5 ครั้ง/นาที → 429 พร้อม Retry-After / ดูลุคเดิมจาก cache ไม่นับ", async () => {
    const headers = asShopper({ ...shopper, id: "rate-limit-user" });
    db.bodyType.findUnique.mockResolvedValue({ body_type: "PEAR", description: null } as any);
    db.product.findMany.mockResolvedValue([] as any);
    for (let i = 0; i < 5; i++) {
      await request(app).post("/stylist/looks").set(headers).send({ occasion: "เดท", refresh: true });
    }
    const cached = await request(app).post("/stylist/looks").set(headers).send({ occasion: "เดท" });
    expect(cached.status).toBe(200);

    const res = await request(app).post("/stylist/looks").set(headers).send({ occasion: "เดท", refresh: true });
    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
    expect(res.body.retry_after).toBeGreaterThan(0);
  });

  it("สำเร็จ → 200 พร้อมลุค", async () => {
    const headers = asShopper({ ...shopper, id: "stylist-ok" });
    db.bodyType.findUnique.mockResolvedValue({ body_type: "PEAR", description: null } as any);
    db.product.findMany.mockResolvedValue([] as any);
    const res = await request(app).post("/stylist/looks").set(headers).send({ occasion: "เดท" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ occasion: "เดท", body_type: "PEAR", looks: [] });
    expect(res.body.data.notice).toMatch(/ยังไม่มีสินค้า/);
  });
});

describe("/ai-reports (แจ้งปัญหาภาพ AI)", () => {
  const valid = { category: "try_on", title: "ภาพเพี้ยน", message: "แขนหายไปข้างหนึ่งครับ", page_url: "/tryon", try_on_log_id: "l1" };

  it("category อื่นที่ยังไม่เปิด → 400", async () => {
    const res = await request(app).post("/ai-reports").set(asShopper()).send({ ...valid, category: "OTHER" });
    expect(res.status).toBe(400);
  });

  it("ไม่ส่ง try_on_log_id → 400 ให้เลือกภาพ", async () => {
    const { try_on_log_id: _omit, ...noLog } = valid;
    const res = await request(app).post("/ai-reports").set(asShopper()).send(noLog);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("กรุณาเลือกภาพที่ต้องการรายงาน");
  });

  it("ภาพที่คืนโควตาไปแล้ว → 400", async () => {
    db.tryOnLog.findFirst.mockResolvedValue({ id: "l1", refunded_at: new Date(), provider: "fal", created_at: new Date() } as any);
    const res = await request(app).post("/ai-reports").set(asShopper()).send(valid);
    expect(res.status).toBe(400);
    expect(db.aiReport.create).not.toHaveBeenCalled();
  });

  it("ภาพจาก cache → 400", async () => {
    db.tryOnLog.findFirst.mockResolvedValue({ id: "l1", refunded_at: null, provider: "cache", created_at: new Date() } as any);
    const res = await request(app).post("/ai-reports").set(asShopper()).send(valid);
    expect(res.status).toBe(400);
    expect(db.aiReport.create).not.toHaveBeenCalled();
  });

  it("ภาพของวันก่อน → 400", async () => {
    db.tryOnLog.findFirst.mockResolvedValue({ id: "l1", refunded_at: null, provider: "fal", created_at: new Date(Date.now() - 2 * 86400_000) } as any);
    const res = await request(app).post("/ai-reports").set(asShopper()).send(valid);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("รายงานได้เฉพาะภาพที่สร้างในวันนี้");
    expect(db.aiReport.create).not.toHaveBeenCalled();
  });

  it("ภาพที่เคยถูกรายงานแล้ว → 400", async () => {
    db.tryOnLog.findFirst.mockResolvedValue({ id: "l1", refunded_at: null, provider: "fal", created_at: new Date() } as any);
    db.aiReport.findFirst.mockResolvedValueOnce({ id: "r0" } as any);
    const res = await request(app).post("/ai-reports").set(asShopper()).send(valid);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/เคยถูกรายงานแล้ว/);
    expect(db.aiReport.create).not.toHaveBeenCalled();
  });

  it("หัวข้อสั้นเกิน → 400", async () => {
    const res = await request(app).post("/ai-reports").set(asShopper()).send({ ...valid, title: "a" });
    expect(res.status).toBe(400);
  });

  it("รายละเอียดสั้นเกิน → 400", async () => {
    const res = await request(app).post("/ai-reports").set(asShopper()).send({ ...valid, message: "สั้น" });
    expect(res.status).toBe(400);
  });

  it("page_url เป็น URL ภายนอก → 400", async () => {
    const res = await request(app).post("/ai-reports").set(asShopper()).send({ ...valid, page_url: "https://evil.com" });
    expect(res.status).toBe(400);
  });

  it("ส่งซ้ำภายใน 1 นาที → 429", async () => {
    const headers = asShopper();
    db.tryOnLog.findFirst.mockResolvedValue({ id: "l1", refunded_at: null, provider: "fal", created_at: new Date() } as any);
    db.aiReport.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "r0" } as any);
    expect((await request(app).post("/ai-reports").set(headers).send(valid)).status).toBe(429);
  });

  it("ส่งเป็น multipart → 201 ผูกกับภาพลองชุดที่รายงาน", async () => {
    const headers = asShopper();
    db.tryOnLog.findFirst.mockResolvedValue({ id: "l1", refunded_at: null, provider: "fal", created_at: new Date() } as any);
    db.aiReport.findFirst.mockResolvedValue(null);
    db.aiReport.create.mockImplementation((async (a: any) => a.data) as any);
    const res = await request(app)
      .post("/ai-reports")
      .set(headers)
      .field("category", valid.category)
      .field("try_on_log_id", valid.try_on_log_id)
      .field("title", valid.title)
      .field("message", valid.message);
    expect(res.status).toBe(201);
    expect(res.body.report).toMatchObject({ category: "TRY_ON", user_id: shopper.id, try_on_log_id: "l1" });
  });

  it("แนบไฟล์มา → 400 (ไม่รับไฟล์แนบ)", async () => {
    const res = await request(app)
      .post("/ai-reports")
      .set(asShopper())
      .attach("image", tinyPng, { filename: "s.png", contentType: "image/png" });
    expect(res.status).toBe(400);
    expect(db.aiReport.create).not.toHaveBeenCalled();
  });
});

describe("/images (รูปร่างกาย 4 มุม)", () => {
  const passAll = {
    is_real_person: true, is_standing_straight: true, no_pose: true, clear_enough: true,
    head_in_frame: true, feet_in_frame: true, face_visible: true, both_eyes_visible: true,
    nose_points_to: "toward_camera", both_shoulders_equal: true,
  };

  const mockS3Image = () =>
    s3Send.mockResolvedValue({ Body: { transformToByteArray: async () => new Uint8Array(tinyPng) } });

  it("verify มุมไม่ถูกต้อง → 400", async () => {
    const res = await request(app)
      .post("/images/verify/top")
      .set(asShopper())
      .attach("image", tinyPng, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(400);
  });

  it("verify ไม่แนบรูป → 400", async () => {
    expect((await request(app).post("/images/verify/front").set(asShopper())).status).toBe(400);
  });

  it("verify AI ตรวจผ่าน → 200 พร้อม tempKey", async () => {
    const headers = asShopper();
    mockS3Image();
    generateContent.mockResolvedValue({ text: JSON.stringify(passAll) });
    const res = await request(app)
      .post("/images/verify/front")
      .set(headers)
      .attach("image", tinyPng, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(200);
    expect(res.body.tempKey).toMatch(/^temp\/user-1\//);
  });

  it("verify AI ตรวจไม่ผ่าน → 422 พร้อมเหตุผลภาษาไทย", async () => {
    const headers = asShopper();
    mockS3Image();
    generateContent.mockResolvedValue({ text: JSON.stringify({ ...passAll, feet_in_frame: false }) });
    const res = await request(app)
      .post("/images/verify/front")
      .set(headers)
      .attach("image", tinyPng, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(422);
    expect(res.body.reason).toContain("เท้า");
  });

  it("confirm ไม่มี body_id → 400", async () => {
    const res = await request(app).post("/images/body").set(asShopper()).send({ tempKeys: { front: "x" } });
    expect(res.status).toBe(400);
  });

  it("confirm tempKey ของคนอื่น / path traversal → 400", async () => {
    const res = await request(app)
      .post("/images/body")
      .set(asShopper())
      .send({ body_id: "b1", tempKeys: { front: "temp/other-user/a.png" } });
    expect(res.status).toBe(400);
    const res2 = await request(app)
      .post("/images/body")
      .set(asShopper())
      .send({ body_id: "b1", tempKeys: { front: "temp/user-1/../x.png" } });
    expect(res2.status).toBe(400);
  });

  it("confirm tempKey ซ้ำกัน → 400", async () => {
    const res = await request(app)
      .post("/images/body")
      .set(asShopper())
      .send({ body_id: "b1", tempKeys: { front: "temp/user-1/a.png", back: "temp/user-1/a.png" } });
    expect(res.status).toBe(400);
  });

  it("confirm body ไม่ใช่ของตัวเอง → 403", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post("/images/body")
      .set(headers)
      .send({ body_id: "b1", tempKeys: { front: "temp/user-1/a.png" } });
    expect(res.status).toBe(403);
  });

  it("confirm สำเร็จ → ย้ายไฟล์ไป body-images/ และลบรูปเก่า", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue({ id: "b1" } as any);
    db.image.findUnique.mockResolvedValue({ s3: "https://test-bucket.s3.x.amazonaws.com/body-images/user-1/old.png" } as any);
    db.image.upsert.mockImplementation((async (a: any) => a.create) as any);

    const res = await request(app)
      .post("/images/body")
      .set(headers)
      .send({ body_id: "b1", tempKeys: { front: "temp/user-1/a.png" } });

    expect(res.status).toBe(201);
    expect(res.body.data[0].s3).toMatch(/body-images\/user-1\//);
    const commands = s3Send.mock.calls.map((c) => c[0].constructor.name);
    expect(commands).toEqual(["CopyObjectCommand", "DeleteObjectCommand", "DeleteObjectCommand"]);
  });

  it("GET /images/body/:bodyId ของคนอื่น → 403", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue(null);
    expect((await request(app).get("/images/body/b1").set(headers)).status).toBe(403);
  });

  it("GET /images/body/:bodyId → presigned URL", async () => {
    const headers = asShopper();
    db.body.findFirst.mockResolvedValue({ id: "b1" } as any);
    db.image.findMany.mockResolvedValue([{ angle: "front", s3: "https://b.s3.amazonaws.com/body-images/user-1/a.png" }] as any);
    const res = await request(app).get("/images/body/b1").set(headers);
    expect(res.body.data[0].s3).toBe("https://signed.test/body-images/user-1/a.png");
  });
});

describe("public routes (ไม่ต้อง login)", () => {
  it("GET /shops → เฉพาะร้านที่อนุมัติ + logo_url", async () => {
    db.brand.findMany.mockResolvedValue([{ id: "b1", brand_name: "A", slug: "a", logo_key: "brand-logos/b1/l.png" }] as any);
    const res = await request(app).get("/shops");
    expect(res.status).toBe(200);
    expect(res.body[0]).toEqual({ id: "b1", brand_name: "A", slug: "a", logo_url: "https://signed.test/brand-logos/b1/l.png" });
    expect(db.brand.findMany.mock.calls[0][0]!.where).toMatchObject({ status: "APPROVED" });
  });

  it("GET /products → สินค้าพร้อม shop_name", async () => {
    db.product.findMany.mockResolvedValue([
      { id: "p1", brand: { brand_name: "A", slug: "a" }, images: [], colors: [] },
    ] as any);
    const res = await request(app).get("/products");
    expect(res.status).toBe(200);
    expect(res.body.products[0].shop_name).toBe("A");
  });

  it("GET /products/:id ไม่พบ → 404", async () => {
    db.product.findFirst.mockResolvedValue(null);
    expect((await request(app).get("/products/p-x")).status).toBe(404);
  });

  describe("GET /products/:id ตารางไซส์", () => {
    const row = (id: string, size: string, chest: number) => ({ id, size, chest, waist: null, hips: null, length: null });
    const base = {
      id: "p1", brand_id: "b1", category: "top", images: [], colors: [], size_charts: [],
      brand: { brand_name: "A", slug: "a", logo_key: null },
    };

    it("สินค้าที่อ้างอิงตารางร้าน → ส่งแถวของหมวดสินค้าใน size_charts (ไม่ส่งตารางดิบ)", async () => {
      db.product.findFirst.mockResolvedValue({
        ...base,
        size_chart: { entries: [{ category: "top", rows: [row("r1", "M", 84)] }, { category: "bottom", rows: [row("r2", "L", 90)] }] },
      } as any);
      const res = await request(app).get("/products/p1");
      expect(res.status).toBe(200);
      expect(res.body.product.size_charts.map((r: any) => r.size)).toEqual(["M"]);
      expect(res.body.product.size_groups).toEqual([]);
      expect(res.body.product).not.toHaveProperty("size_chart");
    });

    it("สินค้า set → size_groups ท่อนบน/ท่อนล่าง ใช้ set_top+set_bottom ก่อน top+bottom", async () => {
      db.product.findFirst.mockResolvedValue({
        ...base,
        category: "set",
        size_chart: {
          entries: [
            { category: "top", rows: [row("t", "S", 80)] },
            { category: "bottom", rows: [row("b", "S", 60)] },
            { category: "set_top", rows: [row("st", "M", 84)] },
            { category: "set_bottom", rows: [row("sb", "M", 66)] },
          ],
        },
      } as any);
      const res = await request(app).get("/products/p1");
      expect(res.body.product.size_charts).toEqual([]);
      expect(res.body.product.size_groups.map((g: any) => [g.label, g.rows[0].size])).toEqual([["ท่อนบน", "M"], ["ท่อนล่าง", "M"]]);
    });

    it("สินค้า set กับตารางเก่า (top+bottom) → fallback / ตารางเฉพาะตัวของสินค้าสำคัญกว่า", async () => {
      const entries = [{ category: "top", rows: [row("t", "S", 80)] }, { category: "bottom", rows: [row("b", "S", 60)] }];
      db.product.findFirst.mockResolvedValue({ ...base, category: "set", size_chart: { entries } } as any);
      const legacy = await request(app).get("/products/p1");
      expect(legacy.body.product.size_groups).toHaveLength(2);

      db.product.findFirst.mockResolvedValue({ ...base, size_charts: [row("own", "XL", 99)], size_chart: { entries } } as any);
      const own = await request(app).get("/products/p1");
      expect(own.body.product.size_charts.map((r: any) => r.size)).toEqual(["XL"]);
    });
  });

  it("GET /models → เฉพาะโมเดลที่เปิดให้เลือก", async () => {
    db.model.findMany.mockResolvedValue([] as any);
    const res = await request(app).get("/models");
    expect(res.status).toBe(200);
    expect(db.model.findMany.mock.calls[0][0]!.where).toEqual({ is_active: true, is_selectable: true });
  });

  it("DB ล่ม → 500", async () => {
    db.product.findMany.mockRejectedValue(new Error("db"));
    expect((await request(app).get("/products")).status).toBe(500);
  });
});

describe("GET /stylist/products (เลือกทีละชิ้น)", () => {
  it("ไม่ login → 401", async () => {
    expect((await request(app).get("/stylist/products")).status).toBe(401);
  });

  it("กรองตามเพศ เฉพาะสินค้าที่ลูกค้าเห็นได้ และบอกโอกาสที่ตรงแท็ก", async () => {
    const headers = asShopper({ ...shopper, gender: "FEMALE" });
    const base = { images: [{ id: "i1", s3_key: "k.png" }], brand: { brand_name: "Shop A", slug: "shop-a" } };
    db.product.findMany.mockResolvedValue([
      { ...base, id: "p1", price: "299.50", occasions: ["Casual"] },
      { ...base, id: "p2", price: null, occasions: [] },
    ] as any);
    const res = await request(app).get("/stylist/products").set(headers);
    expect(res.status).toBe(200);
    expect(db.product.findMany.mock.calls[0][0]!.where).toMatchObject({
      is_active: true, brand: { status: "APPROVED" }, gender: { in: ["FEMALE", "UNISEX"] },
    });
    expect(res.body.products[0]).toMatchObject({ price: 299.5, shop_name: "Shop A", occasion_keys: ["เดท", "เที่ยว"] });
    expect(res.body.products[0].images[0].s3_key).toBeUndefined();
    expect(res.body.products[1]).toMatchObject({ price: null, occasion_keys: [] });
  });

  it("ยังไม่ระบุเพศ → ไม่กรองเพศ", async () => {
    const headers = asShopper({ ...shopper, gender: null });
    db.product.findMany.mockResolvedValue([] as any);
    await request(app).get("/stylist/products").set(headers);
    expect(db.product.findMany.mock.calls[0][0]!.where).not.toHaveProperty("gender");
  });

  it("DB ล่ม → 500", async () => {
    const headers = asShopper();
    db.product.findMany.mockRejectedValue(new Error("down"));
    expect((await request(app).get("/stylist/products").set(headers)).status).toBe(500);
  });
});

describe("/stylist/image-search", () => {
  it("ยังไม่ login → 401", async () => {
    const res = await request(app).post("/stylist/image-search").attach("image", Buffer.from(tinyPng), "a.png");
    expect(res.status).toBe(401);
  });

  it("ไม่แนบรูป → 400", async () => {
    const res = await request(app).post("/stylist/image-search").set(asShopper());
    expect(res.status).toBe(400);
  });

  it("ไฟล์ที่ไม่ใช่ JPG/PNG/WebP → 400", async () => {
    const res = await request(app)
      .post("/stylist/image-search")
      .set(asShopper())
      .attach("image", Buffer.from("GIF89a"), { filename: "a.gif", contentType: "image/gif" });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain("JPG");
  });

  it("ค้นหาสำเร็จ → 200 พร้อม id สินค้า", async () => {
    const headers = asShopper();
    db.aiPrompt.findUnique.mockResolvedValue(null);
    generateContent.mockResolvedValueOnce({ text: JSON.stringify({ is_clothing: false, category: "unknown", colors: [], keywords: [] }) });
    const res = await request(app)
      .post("/stylist/image-search")
      .set(headers)
      .attach("image", Buffer.from(tinyPng), { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ product_ids: [], attributes: null, reason: "NOT_CLOTHING" });
  });
});
