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

describe("PUT แก้สินค้า — ตรวจ input", () => {
  // สินค้าเดิมในร้าน: 1 สี มีรูปหน้า 1 รูป
  const existing = (over: Record<string, unknown> = {}) => ({
    id: "p1", category: "top", size_chart_id: null, size_charts: [{ id: "r1" }], images: [],
    colors: [{ id: "c1", name: "ดำ", images: [{ id: "i1", s3_key: "k1", view: "FRONT", piece: null }] }],
    ...over,
  });
  const put = (headers: Record<string, string>, body: Record<string, unknown>) =>
    request(app).put(`${base}/p1`).set(headers).send(body);

  it.each<[string, Record<string, unknown>, RegExp]>([
    ["หมวดว่าง", { category: " " }, /category/],
    ["ราคาติดลบ", { price: -1 }, /price/],
    ["คำอธิบายไม่ใช่ข้อความ", { description: 5 }, /description/],
    ["SKU ไม่ใช่ข้อความ", { sku: 5 }, /SKU/],
    ["เพศไม่ถูกต้อง", { gender: "KID" }, /gender/],
    ["seasons ผิดรูปแบบ", { seasons: "{bad" }, /seasons/],
    ["occasions ผิดรูปแบบ", { occasions: "[1]" }, /occasions/],
    ["ตารางไซส์ค่าติดลบ", { size_chart: JSON.stringify([{ size: "M", chest: -1 }]) }, /size chart/],
    ["colors ผิดรูปแบบ", { colors: "{bad" }, /colors/],
    ["สถานะไม่ถูกต้อง", { is_active: "maybe" }, /status/],
    ["remove_image_ids ไม่ใช่ JSON", { remove_image_ids: "{bad" }, /remove_image_ids/],
    ["remove_image_ids ซ้ำ", { remove_image_ids: '["i1","i1"]' }, /remove_image_ids/],
    ["remove_color_ids ไม่ใช่ JSON", { remove_color_ids: "{bad" }, /remove_color_ids/],
    ["remove_color_ids ไม่ใช่ string", { remove_color_ids: "[1]" }, /remove_color_ids/],
    ["สีใหม่ไม่มีรูปด้านหน้า", { colors: JSON.stringify([{ name: "แดง" }]) }, /ด้านหน้า/],
  ])("%s → 400 และไม่แตะ DB", async (_label, body, message) => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(existing() as any);
    const res = await put(headers, body);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
    expect(db.product.update).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, string>, RegExp]>([
    ["ไม่ระบุสี", {}, /สี/],
    ["จำนวน views ไม่ตรงกับรูป", { colors: '[{"id":"c1","name":"ดำ"}]' }, /IMAGE_VIEW_COUNT_MISMATCH/],
    ["color_indexes เกินจำนวนสี", { colors: '[{"id":"c1","name":"ดำ"}]', views: "BACK", color_indexes: "4" }, /color_indexes/],
  ])("แนบรูปใหม่แต่%s → 400 และลบรูปที่อัปโหลดค้างใน S3", async (_label, fields, message) => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(existing() as any);
    const { s3 } = await import("../../src/middlewares/upload");
    const req = request(app).put(`${base}/p1`).set(headers);
    for (const [k, v] of Object.entries(fields)) req.field(k, v);
    const res = await withImage(req);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
    const deletes = (s3.send as any).mock.calls.filter((c: any) => c[0].constructor.name === "DeleteObjectCommand");
    expect(deletes).toHaveLength(1);
    expect(deletes[0][0].input.Key).toMatch(/^brand-products\/brand-1\//);
  });

  it("หมวดบังคับตารางไซส์ แต่สินค้าไม่มีตารางเลย → 400", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(existing({ size_charts: [] }) as any);
    const res = await put(headers, { name: "x" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/ตารางไซส์/);
  });

  it("ตารางไซส์กลางไม่พบ (หรือเป็นของร้านอื่น) → 400", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(existing() as any);
    db.brandSizeChart.findFirst.mockResolvedValue(null);
    const res = await put(headers, { size_chart_id: "sc-x" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("ไม่พบตารางไซส์ที่เลือก");
    expect(db.brandSizeChart.findFirst.mock.calls[0][0]!.where).toEqual({ id: "sc-x", brand_id: "brand-1" });
  });

  it("ตารางไซส์กลางไม่มีหมวดของสินค้า → 400", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(existing() as any);
    db.brandSizeChart.findFirst.mockResolvedValue({ id: "sc1", is_freesize: false, entries: [] } as any);
    const res = await put(headers, { size_chart_id: "sc1" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/ไม่มีข้อมูลสำหรับหมวดหมู่นี้/);
  });

  it("set: ลบรูปเต็มชุดด้านหน้าออกจนไม่เหลือ → 400", async () => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(existing({
      category: "set",
      colors: [{ id: "c1", name: "ดำ", images: [{ id: "i1", s3_key: "k1", view: "FRONT", piece: "SET" }] }],
    }) as any);
    const res = await put(headers, { remove_image_ids: '["i1"]' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/รูปเต็มชุด/);
  });
});

describe("PUT แก้สินค้า — สำเร็จ / ผิดพลาด", () => {
  const row = {
    id: "p1", category: "top", size_chart_id: null, size_charts: [{ id: "r1" }], images: [],
    colors: [{ id: "c1", name: "ดำ", images: [{ id: "i1", s3_key: "k1", view: "FRONT", piece: null }] }],
  };
  const login = (product: Record<string, unknown> = row) => {
    const headers = asBrandMember("ADMIN");
    db.product.findFirst.mockResolvedValue(product as any);
    db.$queryRaw.mockResolvedValue([{ id: "p1" }] as any);
    return headers;
  };
  const deletedKeys = async () => {
    const { s3 } = await import("../../src/middlewares/upload");
    return (s3.send as any).mock.calls
      .filter((c: any) => c[0].constructor.name === "DeleteObjectCommand")
      .map((c: any) => c[0].input.Key);
  };

  it("แก้ข้อมูลทั่วไป → trim, ค่าว่างเป็น null และแตะเฉพาะ field ที่ส่งมา", async () => {
    const headers = login();
    const res = await request(app).put(`${base}/p1`).set(headers).send({
      name: " เสื้อใหม่ ", price: "", description: "  ", sku: null, fabric: " ฝ้าย ", is_active: "false", gender: "MALE",
      seasons: '["Summer"]', occasions: '["Work"]',
    });
    expect(res.status).toBe(200);
    expect(db.product.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: {
        name: "เสื้อใหม่", price: null, description: null, sku: null, fabric: "ฝ้าย", is_active: false, gender: "MALE",
        seasons: ["Summer"], occasions: ["Work"],
      },
    });
  });

  it("แทนที่ตารางไซส์เฉพาะตัว → ล้างของเดิมและเลิกอ้างตารางกลาง", async () => {
    const headers = login();
    const res = await request(app).put(`${base}/p1`).set(headers).send({ size_chart: JSON.stringify([{ size: "L", chest: 40 }]) });
    expect(res.status).toBe(200);
    const data = db.product.update.mock.calls[0][0].data as any;
    expect(data.size_chart_id).toBeNull();
    expect(data.size_charts.deleteMany).toEqual({});
    expect(data.size_charts.create[0]).toMatchObject({ size: "L" });
  });

  it("เปลี่ยนหมวดเป็น accessories → ล้างตารางไซส์แม้ฟอร์มส่งมา", async () => {
    const headers = login();
    const res = await request(app).put(`${base}/p1`).set(headers)
      .send({ category: "accessories", size_chart: JSON.stringify([{ size: "L", chest: 40 }]) });
    expect(res.status).toBe(200);
    expect((db.product.update.mock.calls[0][0].data as any).size_charts).toEqual({ deleteMany: {} });
  });

  it("เพิ่มสีใหม่พร้อมรูป + แก้ชื่อสีเดิม → รูปผูกกับสีใหม่และต่อท้ายลำดับเดิม", async () => {
    const headers = login();
    db.productColor.findFirst.mockResolvedValue({ id: "c1" } as any);
    db.productColor.create.mockResolvedValue({ id: "c2" } as any);
    db.productImage.findFirst.mockResolvedValue({ sort_order: 4 } as any);
    db.productImage.create.mockResolvedValue({ id: "i2", view: "FRONT" } as any);
    const res = await withImage(
      request(app).put(`${base}/p1`).set(headers)
        .field("colors", JSON.stringify([{ id: "c1", name: "ดำเข้ม" }, { name: "แดง", hex: "#f00" }]))
        .field("views", "FRONT").field("color_indexes", "1")
    );
    expect(res.status).toBe(200);
    expect(db.productColor.update.mock.calls[0][0]).toMatchObject({ where: { id: "c1" }, data: { name: "ดำเข้ม" } });
    expect(db.productColor.create.mock.calls[0][0].data).toMatchObject({ product_id: "p1", name: "แดง", hex: "#f00" });
    expect(db.productImage.create.mock.calls[0][0].data).toMatchObject({ color_id: "c2", sort_order: 5, view: "FRONT" });
    expect(await deletedKeys()).toEqual([]);
  });

  it("ลบรูป → ลบเฉพาะรูปของสินค้านี้ แล้วลบไฟล์ใน S3", async () => {
    const headers = login();
    db.productImage.findMany.mockResolvedValue([{ id: "i1", s3_key: "brand-products/brand-1/old.png" }] as any);
    const res = await request(app).put(`${base}/p1`).set(headers).send({ remove_image_ids: '["i1"]' });
    expect(res.status).toBe(200);
    expect(db.productImage.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["i1"] }, product_id: "p1" } });
    expect(await deletedKeys()).toEqual(["brand-products/brand-1/old.png"]);
  });

  it("ลบสี → ลบเฉพาะสีของสินค้านี้", async () => {
    const headers = login();
    db.productColor.findMany.mockResolvedValue([{ id: "c1", images: [] }] as any);
    const res = await request(app).put(`${base}/p1`).set(headers).send({ remove_color_ids: '["c1"]' });
    expect(res.status).toBe(200);
    expect(db.productColor.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["c1"] }, product_id: "p1" } });
  });

  it("set: เติมรูปเต็มชุดให้สีเดิม → 200 พร้อมบันทึก piece", async () => {
    const headers = login({ ...row, category: "set", colors: [{ id: "c1", name: "ดำ", images: [] }] });
    db.productColor.findFirst.mockResolvedValue({ id: "c1" } as any);
    db.productImage.findFirst.mockResolvedValue(null);
    db.productImage.create.mockResolvedValue({ id: "i2", view: "FRONT" } as any);
    const res = await withImage(
      request(app).put(`${base}/p1`).set(headers)
        .field("colors", '[{"id":"c1","name":"ดำ"}]').field("views", "FRONT").field("color_indexes", "0").field("pieces", "SET")
    );
    expect(res.status).toBe(200);
    expect(db.productImage.create.mock.calls[0][0].data).toMatchObject({ color_id: "c1", piece: "SET", sort_order: 0 });
  });

  it.each<[string, Record<string, string>, string]>([
    ["รูป", { remove_image_ids: '["i-other"]' }, "Invalid image IDs"],
    ["สี", { remove_color_ids: '["c-other"]' }, "Invalid color IDs"],
    ["สี (แก้ชื่อ)", { colors: '[{"id":"c-other","name":"x"}]' }, "Invalid color IDs"],
  ])("อ้างถึง%sของสินค้าอื่น → 400", async (_label, body, message) => {
    const headers = login();
    db.productImage.findMany.mockResolvedValue([] as any);
    db.productColor.findMany.mockResolvedValue([] as any);
    db.productColor.findFirst.mockResolvedValue(null);
    const res = await request(app).put(`${base}/p1`).set(headers).send(body);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(message);
  });

  it("SKU ซ้ำ → 409, error อื่น → 500", async () => {
    let headers = login();
    db.product.update.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    expect((await request(app).put(`${base}/p1`).set(headers).send({ sku: "A" })).status).toBe(409);
    headers = login();
    db.product.update.mockRejectedValueOnce(new Error("db down"));
    expect((await request(app).put(`${base}/p1`).set(headers).send({ sku: "A" })).status).toBe(500);
  });

  it("ลบสี → ต้องลบไฟล์รูปของสีนั้นใน S3 ด้วย", async () => {
    const headers = login();
    const images = [{ id: "i1", s3_key: "brand-products/brand-1/old.png" }];
    db.productColor.findMany.mockResolvedValue([{ id: "c1", images }] as any);
    db.productImage.findMany.mockResolvedValue(images as any);
    await request(app).put(`${base}/p1`).set(headers).send({ remove_color_ids: '["c1"]' });
    expect(await deletedKeys()).toContain("brand-products/brand-1/old.png");
  });

  it("ส่งตารางไซส์ว่างมาล้างของเดิมในหมวดที่บังคับ → ต้องได้ 400", async () => {
    const headers = login();
    const res = await request(app).put(`${base}/p1`).set(headers).send({ size_chart: "[]" });
    expect(res.status).toBe(400);
  });

  it("เลิกอ้างตารางกลางโดยไม่มีตารางเฉพาะตัว → 400 / ยังมีตารางเฉพาะตัว → 200", async () => {
    let headers = login({ ...row, size_chart_id: "sc1", size_charts: [] });
    expect((await request(app).put(`${base}/p1`).set(headers).send({ size_chart_id: "" })).status).toBe(400);
    headers = login();
    expect((await request(app).put(`${base}/p1`).set(headers).send({ size_chart_id: "" })).status).toBe(200);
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

  it("POST หมวด set ต้องมีทั้ง set_top และ set_bottom → ท่อนเดียว 400 / ครบ 201", async () => {
    // asBrandMember ตั้ง mock สิทธิ์แบบใช้ครั้งเดียว → เรียกใหม่ทุกคำขอ
    const post = (body: unknown) => {
      const headers = asBrandMember("ADMIN");
      db.brandSizeChart.findFirst.mockResolvedValue(null);
      db.brandSizeChart.create.mockResolvedValue({ id: "sc1" } as any);
      return request(app).post(sc).set(headers).send(body as object);
    };
    const row = [{ size: "M", chest: 36 }];

    const half = { ...payload, entries: [{ category: "set_top", rows: row }] };
    expect((await post(half)).status).toBe(400);

    const both = { ...payload, entries: [{ category: "set_top", rows: row }, { category: "set_bottom", rows: row }] };
    expect((await post(both)).status).toBe(201);
  });

  it("POST Free Size ไม่ใส่ชื่อไซส์ → ข้ามแถวว่าง 201 / ไม่ใช่ Free Size → 400", async () => {
    const post = (body: unknown) => {
      const headers = asBrandMember("ADMIN");
      db.brandSizeChart.findFirst.mockResolvedValue(null);
      db.brandSizeChart.create.mockResolvedValue({ id: "sc1" } as any);
      return request(app).post(sc).set(headers).send(body as object);
    };
    const blank = { ...payload, entries: [{ category: "top", rows: [{ size: " ", chest: 36 }] }] };

    expect((await post({ ...blank, is_freesize: true })).status).toBe(201);
    expect((await post(blank)).status).toBe(400);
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
