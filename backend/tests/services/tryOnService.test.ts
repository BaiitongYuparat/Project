// Virtual Try-On: งานเบื้องหลัง (ประกอบรูป → เรียก provider → fallback → เก็บผลลง S3)
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fal } from "@fal-ai/client";
import { s3 } from "../../src/middlewares/upload";
import { createTryOn, composeGarmentCanvas, parseView, TryOnInputError } from "../../src/services/tryon/tryOnService";
import { getProviderOrder } from "../../src/services/tryon/config";
import { db, tinyPng } from "../helpers";

const s3Send = s3.send as unknown as ReturnType<typeof vi.fn>;
const subscribe = fal.subscribe as unknown as ReturnType<typeof vi.fn>;

const product = (id: string, images: any[], over: Record<string, unknown> = {}) => ({
  id, name: `สินค้า ${id}`, brand_id: "b1", colors: [{ id: "c1", name: "ดำ" }], images, ...over,
});

const setupHappyInputs = () => {
  db.aiConfig.findUnique.mockResolvedValue(null);
  db.body.findFirst.mockResolvedValue({ images: [{ s3: "body-images/u1/front.png" }] } as any);
  db.product.findFirst.mockResolvedValue(
    product("p1", [{ s3_key: "brand-products/b1/a.png", piece: "SET", color_id: "c1" }]) as any
  );
  db.tryOnLog.findFirst.mockResolvedValue(null);
  db.tryOnLog.count.mockResolvedValue(0);
  db.tryOnLog.create.mockImplementation((async (a: any) => ({ id: "log-1", ...a.data })) as any);
  s3Send.mockImplementation(async (cmd: any) =>
    cmd.constructor.name === "GetObjectCommand"
      ? { Body: { transformToByteArray: async () => new Uint8Array(tinyPng) } }
      : {}
  );
  vi.stubGlobal("fetch", vi.fn(async () => new Response(tinyPng, { status: 200 })));
};

const waitForFinish = () => vi.waitFor(() => expect(db.tryOnLog.update).toHaveBeenCalled(), { timeout: 5000 });

beforeEach(() => {
  delete process.env.TRYON_PROVIDER;
});

describe("helper", () => {
  it("parseView รับตัวเล็ก/ใหญ่ และปฏิเสธค่าแปลก", () => {
    expect(parseView("Front")).toBe("FRONT");
    expect(parseView("left")).toBe("LEFT");
    expect(parseView("top")).toBeNull();
    expect(parseView(1)).toBeNull();
  });

  it("ไม่มี BFL_API_KEY → ข้าม bfl ไปใช้ fal อัตโนมัติ", () => {
    expect(
      getProviderOrder({
        provider: "bfl", fallbacks: ["fal", "fal-edit", "fal"], prompt_template: "",
        limit_enabled: true, daily_limit: 3, max_pending: 2,
      })
    ).toEqual(["fal", "fal-edit"]);
  });

  it("composeGarmentCanvas รวมหลายชิ้นเป็น JPEG เดียว", async () => {
    s3Send.mockResolvedValue({ Body: { transformToByteArray: async () => new Uint8Array(tinyPng) } });
    const buf = await composeGarmentCanvas(["a", "b", "c"]);
    expect(buf.subarray(0, 2).toString("hex")).toBe("ffd8"); // JPEG magic
  });
});

describe("createTryOn — ตรวจ input", () => {
  it("ไม่เลือกสินค้า → error", async () => {
    await expect(createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [] })).rejects.toBeInstanceOf(TryOnInputError);
  });

  it("สินค้าไม่มีรูปมุมที่เลือก → 422", async () => {
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.body.findFirst.mockResolvedValue({ images: [{ s3: "x" }] } as any);
    db.product.findFirst.mockResolvedValue(product("p1", []) as any);
    await expect(
      createTryOn({ userId: "u1", source: { type: "body" }, view: "BACK", items: [{ product_id: "p1" }] })
    ).rejects.toMatchObject({ status: 422 });
  });

  it("โมเดลไม่มีรูปมุมที่เลือก → 422", async () => {
    db.aiConfig.findUnique.mockResolvedValue(null);
    db.model.findFirst.mockResolvedValue({ image_front: "f", image_back: null } as any);
    db.product.findFirst.mockResolvedValue(product("p1", [{ s3_key: "a", piece: null, color_id: "c1" }]) as any);
    await expect(
      createTryOn({ userId: "u1", source: { type: "model", model_id: "m1" }, view: "BACK", items: [{ product_id: "p1" }] })
    ).rejects.toMatchObject({ status: 422 });
  });

  it("สินค้าแยกท่อน TOP/BOTTOM → ใช้ทั้งสองรูป และ prompt มีชื่อสี+สินค้า", async () => {
    setupHappyInputs();
    db.product.findFirst.mockResolvedValue(
      product("p1", [
        { s3_key: "top.png", piece: "TOP", color_id: "c1" },
        { s3_key: "bottom.png", piece: "BOTTOM", color_id: "c1" },
      ]) as any
    );
    subscribe.mockResolvedValue({ data: { images: [{ url: "https://fal/out.jpg" }] }, requestId: "r1" });

    const log = await createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }] });
    await waitForFinish();

    expect(log.prompt).toContain("ดำ สินค้า p1");
    const gets = s3Send.mock.calls.filter((c) => c[0].constructor.name === "GetObjectCommand").map((c) => c[0].input.Key);
    expect(gets).toEqual(expect.arrayContaining(["top.png", "bottom.png"]));
  });
});

describe("runTryOn — provider และ fallback", () => {
  it("fal สำเร็จ → SUCCESS เก็บผลที่ tryon/{userId}/ และลบไฟล์ชั่วคราว", async () => {
    setupHappyInputs();
    subscribe.mockResolvedValue({ data: { images: [{ url: "https://fal/out.jpg" }] }, requestId: "req-9" });

    await createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }] });
    await waitForFinish();

    const data = db.tryOnLog.update.mock.calls[0][0].data as any;
    expect(data).toMatchObject({ status: "SUCCESS", provider: "fal", request_id: "req-9" });
    expect(data.result_s3_key).toMatch(/^tryon\/u1\//);
    await vi.waitFor(() => {
      const deleted = s3Send.mock.calls.filter((c) => c[0].constructor.name === "DeleteObjectCommand").map((c) => c[0].input.Key);
      expect(deleted.filter((k: string) => k.startsWith("tryon-tmp/"))).toHaveLength(2);
    });
  });

  it("fal ล่ม (503) → fallback ไป fal-edit", async () => {
    setupHappyInputs();
    subscribe
      .mockRejectedValueOnce(Object.assign(new Error("down"), { status: 503 }))
      .mockResolvedValueOnce({ data: { images: [{ url: "https://fal/edit.jpg" }] }, requestId: "r2" });

    await createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }] });
    await waitForFinish();

    expect(subscribe).toHaveBeenCalledTimes(2);
    expect(db.tryOnLog.update.mock.calls[0][0].data).toMatchObject({ status: "SUCCESS", provider: "fal-edit" });
  });

  it("input ไม่ผ่าน safety (422) → ไม่ลองตัวสำรอง, FAILED", async () => {
    setupHappyInputs();
    subscribe.mockRejectedValue(Object.assign(new Error("unsafe"), { status: 422 }));

    await createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }] });
    await waitForFinish();

    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(db.tryOnLog.update.mock.calls[0][0].data).toMatchObject({ status: "FAILED", error_code: "FAL_INVALID_INPUT" });
  });

  it("ทุก provider ล่ม → FAILED", async () => {
    setupHappyInputs();
    subscribe.mockRejectedValue(Object.assign(new Error("no credit"), { status: 403 }));

    await createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }] });
    await waitForFinish();

    expect(subscribe).toHaveBeenCalledTimes(2);
    expect(db.tryOnLog.update.mock.calls[0][0].data).toMatchObject({ status: "FAILED", error_code: "FAL_AUTH_OR_CREDIT" });
  });

  it("ดาวน์โหลดผลจาก provider ไม่ได้ → FAILED DOWNLOAD_FAILED", async () => {
    setupHappyInputs();
    subscribe.mockResolvedValue({ data: { images: [{ url: "https://fal/out.jpg" }] } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));

    await createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }] });
    await waitForFinish();

    expect(db.tryOnLog.update.mock.calls[0][0].data).toMatchObject({ status: "FAILED", error_code: "DOWNLOAD_FAILED" });
  });

  it("regenerate: true → ข้าม cache แม้มีผลเดิม", async () => {
    setupHappyInputs();
    subscribe.mockResolvedValue({ data: { images: [{ url: "https://fal/out.jpg" }] } });

    await createTryOn({ userId: "u1", source: { type: "body" }, view: "FRONT", items: [{ product_id: "p1" }], regenerate: true });
    await waitForFinish();

    expect(db.tryOnLog.findFirst).not.toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalled();
  });
});
