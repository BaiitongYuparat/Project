// /brands/:slug/products และ /brands/:slug/size-charts (ฝั่งผู้ดูแลร้าน)
import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../../src/app";
import { db, asBrandMember, asSuperAdmin, tinyPng } from "../helpers";

const base = "/brands/shop-a/products";

// ฟอร์มสร้างสินค้าที่ถูกต้อง (1 สี, รูปหน้า 1 รูป)
const validProduct = (req: request.Test, over: Record<string, string | null> = {}) => {
  const fields: Record<string, string | null> = {
    name: "เสื้อยืด",
    category: "top",
    price: "299",
    gender: "FEMALE",
    colors: JSON.stringify([{ name: "ดำ", hex: "#000" }]),
    size_chart: JSON.stringify([{ size: "M", chest: 36 }]),
    views: "FRONT",
    color_indexes: "0",
    ...over,
  };
  for (const [k, v] of Object.entries(fields)) if (v !== null) req.field(k, v);
  return req;
};
const withImage = (req: request.Test) => req.attach("images", tinyPng, { filename: "a.png", contentType: "image/png" });

describe("สิทธิ์เข้าถึงสินค้าของร้าน", () => {
  it("ไม่ login → 401", async () => {
    expect((await request(app).get(base)).status).toBe(401);
  });

  it("Super Admin เข้า products ของร้านไม่ได้ → 403", async () => {
    expect((await request(app).get(base).set(asSuperAdmin())).status).toBe(403);
  });

  it("ไม่ใช่สมาชิกร้าน → 403", async () => {
    const headers = asBrandMember("OWNER", { members: [] });
    expect((await request(app).get(base).set(headers)).status).toBe(403);
  });
});

describe("GET สินค้า", () => {
  it("รายการสินค้าของร้าน (query เฉพาะ brand ตัวเอง)", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findMany.mockResolvedValue([] as any);
    const res = await request(app).get(base).set(headers);
    expect(res.status).toBe(200);
    expect(db.product.findMany.mock.calls[0][0]!.where).toMatchObject({ brand_id: "brand-1" });
  });

  it("สินค้าไม่พบ → 404", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(null);
    expect((await request(app).get(`${base}/p-x`).set(headers)).status).toBe(404);
  });
});

describe("POST สร้างสินค้า — validation", () => {
  it.each<[string, Record<string, string | null>, RegExp | string]>([
    ["ไม่มีชื่อ", { name: "" }, /required/],
    ["ราคาติดลบ", { price: "-1" }, /price/],
    ["เพศไม่ถูกต้อง", { gender: "KID" }, /gender/],
    ["seasons ไม่ใช่ JSON array", { seasons: "{bad" }, /seasons/],
    ["occasions มีค่าที่ไม่ใช่ string", { occasions: "[1,2]" }, /occasions/],
    ["ตารางไซส์ค่าติดลบ", { size_chart: JSON.stringify([{ size: "M", chest: -5 }]) }, /size chart/],
    ["หมวดเสื้อผ้าไม่มีตารางไซส์", { size_chart: null }, /ตารางไซส์/],
    ["ไม่มีสี", { colors: "[]" }, /สี/],
    ["จำนวน views ไม่ตรงกับรูป", { views: null }, "IMAGE_VIEW_COUNT_MISMATCH"],
    ["color_indexes เกินจำนวนสี", { color_indexes: "3" }, /color_indexes/],
    ["สีไม่มีรูปด้านหน้า", { views: "BACK" }, /ด้านหน้า/],
  ])("%s → 400", async (_label, over, message) => {
    const headers = asBrandMember("ADMIN");
    const res = await withImage(validProduct(request(app).post(base).set(headers), over));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
    expect(db.product.create).not.toHaveBeenCalled();
  });

  it("ไม่แนบรูป → 400", async () => {
    const res = await validProduct(request(app).post(base).set(asBrandMember("ADMIN")));
    expect(res.status).toBe(400);
  });

  it("แนบไฟล์ไม่ใช่รูป → 400", async () => {
    const res = await validProduct(request(app).post(base).set(asBrandMember("ADMIN"))).attach(
      "images", Buffer.from("x"), { filename: "a.gif", contentType: "image/gif" }
    );
    expect(res.status).toBe(400);
  });

  it("accessories ไม่ต้องมีตารางไซส์", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.create.mockResolvedValue({ id: "p1" } as any);
    db.productColor.create.mockResolvedValue({ id: "c1" } as any);
    db.product.findUniqueOrThrow.mockResolvedValue({ id: "p1", colors: [] } as any);
    const res = await withImage(validProduct(request(app).post(base).set(headers), { category: "accessories", size_chart: null }));
    expect(res.status).toBe(201);
  });

  it("set: ระบุ pieces แต่ไม่มีรูป SET → 400", async () => {
    const res = await withImage(
      validProduct(request(app).post(base).set(asBrandMember("ADMIN")), { category: "set", pieces: "TOP" })
    );
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/รูปรวมทั้งชุด/);
  });

  it("เลือกตารางไซส์กลางที่ไม่มีอยู่ → 400", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findFirst.mockResolvedValue(null);
    const res = await withImage(validProduct(request(app).post(base).set(headers), { size_chart: null, size_chart_id: "sc-x" }));
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("ไม่พบตารางไซส์ที่เลือก");
  });
});

describe("POST สร้างสินค้า — สำเร็จ / ผิดพลาด", () => {
  it("สร้างสำเร็จ → 201 รูปเก็บใต้ brand-products/{brandId}/ และผูกกับสีที่ถูกต้อง", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.create.mockResolvedValue({ id: "p1" } as any);
    db.productColor.create.mockResolvedValue({ id: "c1" } as any);
    db.product.findUniqueOrThrow.mockResolvedValue({ id: "p1", colors: [{ images: [] }] } as any);

    const res = await withImage(validProduct(request(app).post(base).set(headers), { seasons: '["Summer"]' }));

    expect(res.status).toBe(201);
    const productData = db.product.create.mock.calls[0][0].data as any;
    expect(productData).toMatchObject({ brand_id: "brand-1", name: "เสื้อยืด", gender: "FEMALE", seasons: ["Summer"] });
    expect(productData.size_charts.create[0]).toMatchObject({ size: "M" });
    const imageData = db.productImage.create.mock.calls[0][0].data as any;
    expect(imageData).toMatchObject({ product_id: "p1", color_id: "c1", view: "FRONT" });
    expect(imageData.s3_key).toMatch(/^brand-products\/brand-1\//);
  });

  it("SKU ซ้ำ → 409 และลบรูปที่อัปโหลดทิ้ง", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.create.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    const { s3 } = await import("../../src/middlewares/upload");
    const res = await withImage(validProduct(request(app).post(base).set(headers)));
    expect(res.status).toBe(409);
    const deletes = (s3.send as any).mock.calls.filter((c: any) => c[0].constructor.name === "DeleteObjectCommand");
    expect(deletes.length).toBe(1);
  });
});

describe("PUT แก้สินค้า", () => {
  it("ไม่พบสินค้า (ร้านอื่น — lock แถวไม่ได้) → 404", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(null);
    db.$queryRaw.mockResolvedValue([] as any);
    const res = await request(app).put(`${base}/p-x`).set(headers).send({ name: "x" });
    expect(res.status).toBe(404);
  });

  it("ชื่อว่าง → 400", async () => {
    const res = await request(app).put(`${base}/p1`).set(asBrandMember("ADMIN")).send({ name: "  " });
    expect(res.status).toBe(400);
  });

  it("ราคาไม่ถูกต้อง → 400", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue({ id: "p1", category: "top", images: [], colors: [] } as any);
    const res = await request(app).put(`${base}/p1`).set(headers).send({ price: "abc" });
    expect(res.status).toBe(400);
  });
});

describe("DELETE สินค้า", () => {
  it("ลบสินค้าเดียว → ลบรูปใน S3 ด้วย", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findMany.mockResolvedValue([{ id: "p1", images: [{ s3_key: "brand-products/brand-1/a.png" }] }] as any);
    const res = await request(app).delete(`${base}/p1`).set(headers);
    expect(res.status).toBe(200);
    expect(db.product.deleteMany.mock.calls[0][0]!.where).toEqual({ id: { in: ["p1"] }, brand_id: "brand-1" });
  });

  it("ลบสินค้าที่ไม่ใช่ของร้าน → 404", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findMany.mockResolvedValue([] as any);
    expect((await request(app).delete(`${base}/p-other`).set(headers)).status).toBe(404);
    expect(db.product.deleteMany).not.toHaveBeenCalled();
  });

  it("bulk-delete รูปแบบ ids ผิด → 400", async () => {
    const res = await request(app).post(`${base}/bulk-delete`).set(asBrandMember("ADMIN")).send({ productIds: ["", 3] });
    expect(res.status).toBe(400);
  });

  it("bulk-delete สำเร็จ (ตัด id ซ้ำ)", async () => {
    const headers = asBrandMember("OWNER");
    db.product.findMany.mockResolvedValue([{ id: "p1", images: [] }, { id: "p2", images: [] }] as any);
    const res = await request(app).post(`${base}/bulk-delete`).set(headers).send({ productIds: ["p1", "p2", "p1"] });
    expect(res.status).toBe(200);
    expect((db.product.findMany.mock.calls[0][0]!.where as any).id.in).toEqual(["p1", "p2"]);
  });
});

describe("POST recheck รูปที่ตรวจไม่ผ่าน", () => {
  const url = `${base}/p1/images/i1/recheck`;

  it("ไม่พบรูป → 404", async () => {
    const headers = asBrandMember("ADMIN");
    db.productImage.findFirst.mockResolvedValue(null);
    expect((await request(app).post(url).set(headers)).status).toBe(404);
  });

  it("รูปที่ผ่านแล้ว recheck ไม่ได้ → 409", async () => {
    const headers = asBrandMember("ADMIN");
    db.productImage.findFirst.mockResolvedValue({ id: "i1", quality_status: "PASSED", last_checked_at: null } as any);
    expect((await request(app).post(url).set(headers)).status).toBe(409);
  });

  it("กดซ้ำภายใน 30 วินาที → 429", async () => {
    const headers = asBrandMember("ADMIN");
    db.productImage.findFirst.mockResolvedValue({
      id: "i1", s3_key: "brand-products/brand-1/a.png", view: "FRONT", quality_status: "FAILED", last_checked_at: new Date(),
    } as any);
    const res = await request(app).post(url).set(headers);
    expect(res.status).toBe(429);
    expect(res.body.retry_after).toBeGreaterThan(0);
  });
});

describe("/brands/:slug/size-charts", () => {
  const sc = "/brands/shop-a/size-charts";
  const payload = { name: "ไซส์มาตรฐาน", gender: "FEMALE", entries: [{ category: "top", rows: [{ size: "M", chest: 36 }] }] };

  it("GET รายการตารางไซส์ของร้าน", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findMany.mockResolvedValue([] as any);
    expect((await request(app).get(sc).set(headers)).status).toBe(200);
  });

  it("GET ไม่พบ → 404", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findFirst.mockResolvedValue(null);
    expect((await request(app).get(`${sc}/x`).set(headers)).status).toBe(404);
  });

  it.each([
    ["ไม่มีชื่อ", { ...payload, name: "" }],
    ["gender ผิด", { ...payload, gender: "KID" }],
    ["entries ว่าง", { ...payload, entries: [] }],
    ["category ไม่รองรับ", { ...payload, entries: [{ category: "hat", rows: [] }] }],
    ["category ซ้ำ", { ...payload, entries: [payload.entries[0], payload.entries[0]] }],
    ["แถวไม่มี size", { ...payload, entries: [{ category: "top", rows: [{ chest: 1 }] }] }],
  ])("POST %s → 400", async (_l, body) => {
    const res = await request(app).post(sc).set(asBrandMember("ADMIN")).send(body);
    expect(res.status).toBe(400);
  });

  it("POST ชื่อซ้ำในร้าน → 409", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findFirst.mockResolvedValue({ id: "dup" } as any);
    expect((await request(app).post(sc).set(headers).send(payload)).status).toBe(409);
  });

  it("POST สำเร็จ → 201", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findFirst.mockResolvedValue(null);
    db.brandSizeChart.create.mockResolvedValue({ id: "sc1" } as any);
    const res = await request(app).post(sc).set(headers).send(payload);
    expect(res.status).toBe(201);
    expect((db.brandSizeChart.create.mock.calls[0][0].data as any).brand_id).toBe("brand-1");
  });

  it("PUT ไม่พบ → 404", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    expect((await request(app).put(`${sc}/x`).set(headers).send(payload)).status).toBe(404);
  });

  it("DELETE ตารางที่มีสินค้าใช้อยู่ → 409", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findFirst.mockResolvedValue({ id: "sc1", _count: { products: 2 } } as any);
    expect((await request(app).delete(`${sc}/sc1`).set(headers)).status).toBe(409);
    expect(db.brandSizeChart.delete).not.toHaveBeenCalled();
  });

  it("DELETE สำเร็จ", async () => {
    const headers = asBrandMember("ADMIN");
    db.brandSizeChart.findFirst.mockResolvedValue({ id: "sc1", _count: { products: 0 } } as any);
    expect((await request(app).delete(`${sc}/sc1`).set(headers)).status).toBe(200);
  });
});

describe("GET /brands/:slug/dashboard", () => {
  const mockEmpty = () => {
    db.tryOnLog.count.mockResolvedValueOnce(12).mockResolvedValueOnce(10);
    db.tryOnLog.findMany.mockResolvedValue([{ user_id: "u1" }] as any);
    db.product.count.mockResolvedValue(4);
    db.$queryRaw.mockResolvedValue([] as any);
    (db.tryOnLog.groupBy as any).mockResolvedValue([]);
  };

  it("ค่าเริ่มต้น 30 วัน + % เปลี่ยนแปลงเทียบช่วงก่อน", async () => {
    const headers = asBrandMember("ADMIN");
    mockEmpty();
    const res = await request(app).get("/brands/shop-a/dashboard").set(headers);
    expect(res.status).toBe(200);
    expect(res.body.range.days).toBe(30);
    expect(res.body.series).toHaveLength(30);
    expect(res.body.totals.tryons).toEqual({ value: 12, change: 20 });
    expect(res.body.totals.activeProducts).toBe(4);
  });

  it("days ไม่อยู่ใน 7/30/90 → ใช้ 30", async () => {
    const headers = asBrandMember("ADMIN");
    mockEmpty();
    const res = await request(app).get("/brands/shop-a/dashboard?days=365").set(headers);
    expect(res.body.range.days).toBe(30);
  });

  it("days=7 → กราฟ 7 จุด", async () => {
    const headers = asBrandMember("ADMIN");
    mockEmpty();
    const res = await request(app).get("/brands/shop-a/dashboard?days=7").set(headers);
    expect(res.body.series).toHaveLength(7);
  });
});
