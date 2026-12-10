// service ที่ใช้ Gemini: prompt runtime, ตรวจรูปร่างกาย, ตรวจรูปสินค้า, AI Mix & Match
import { describe, it, expect, vi } from "vitest";
import { ai } from "../../lib/gemini";
import { s3 } from "../../src/middlewares/upload";
import {
  getPublishedPrompt,
  renderPromptTemplate,
  resolvePromptConditionals,
  findMissingVariables,
  extractTemplateVariables,
  composePromptText,
} from "../../src/services/aiPromptRuntime";
import { checkBodyImage } from "../../src/services/bodyImageValidationService";
import { processProductImageQuality, isQualitySystemError } from "../../src/services/productImageQuality";
import { getStylistLooks } from "../../src/services/mixAndMatchService";
import { db, tinyPng } from "../helpers";

const generateContent = ai.models.generateContent as unknown as ReturnType<typeof vi.fn>;
const s3Send = s3.send as unknown as ReturnType<typeof vi.fn>;
const mockImage = () => s3Send.mockResolvedValue({ Body: { transformToByteArray: async () => new Uint8Array(tinyPng) } });

describe("aiPromptRuntime — template", () => {
  it("แทนค่า {{var}} และคง placeholder ที่ไม่ได้ส่งมา", () => {
    expect(renderPromptTemplate("สูง {{height}} หนัก {{ weight }} เพศ {{gender}}", { height: "160", weight: "50" }))
      .toBe("สูง 160 หนัก 50 เพศ {{gender}}");
  });

  it("{{#if}} ... {{else}} เลือกตามค่า (ไม่สนตัวพิมพ์)", () => {
    const t = "{{#if product_type == ACCESSORY}}เครื่องประดับ{{else}}เสื้อผ้า{{/if}}";
    expect(resolvePromptConditionals(t, { product_type: "accessory" })).toBe("เครื่องประดับ");
    expect(resolvePromptConditionals(t, { product_type: "CLOTHING" })).toBe("เสื้อผ้า");
    expect(resolvePromptConditionals(t, {})).toBe("เสื้อผ้า");
  });

  it("extract/find ตัวแปรที่ยังขาด (รวมตัวแปรใน if, ไม่นับ else)", () => {
    const t = "{{a}} {{#if b == X}}y{{else}}z{{/if}}";
    expect(extractTemplateVariables(t).sort()).toEqual(["a", "b"]);
    expect(findMissingVariables(t, { a: "1", b: "" })).toEqual(["b"]);
  });

  it("composePromptText รวม system + user", () => {
    const prompt = { system_prompt: " sys ", user_prompt_template: "hi {{n}}" } as any;
    expect(composePromptText(prompt, { n: "A" })).toBe("sys\n\nhi A");
    expect(composePromptText({ ...prompt, system_prompt: "" }, { n: "A" })).toBe("hi A");
  });
});

describe("aiPromptRuntime — getPublishedPrompt", () => {
  it("มีเวอร์ชันที่เผยแพร่ใน DB → ใช้ snapshot ของเวอร์ชันนั้น", async () => {
    db.aiPrompt.findUnique.mockResolvedValue({
      id: "p1", key: "BODY_TYPE_ANALYSIS", name: "x", published_version: 2, system_prompt: "draft-sys",
      user_prompt_template: "draft", variables: [], model: "m", temperature: 0, max_output_tokens: 100, response_format: "JSON",
    } as any);
    db.aiPromptVersion.findUnique.mockResolvedValue({ snapshot: { system_prompt: "published-sys", temperature: 0.4 } } as any);
    const p = await getPublishedPrompt("BODY_TYPE_ANALYSIS");
    expect(p).toMatchObject({ source: "db", version: 2, system_prompt: "published-sys", user_prompt_template: "draft", temperature: 0.4 });
  });

  it("DB ยังไม่มี → fallback ค่าเริ่มต้นในโค้ด", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    const p = await getPublishedPrompt("MIX_AND_MATCH");
    expect(p.source).toBe("default");
    expect(p.user_prompt_template.length).toBeGreaterThan(0);
  });

  it("DB ล่ม → ไม่ throw ใช้ค่าเริ่มต้น", async () => {
    db.aiPrompt.findUnique.mockRejectedValue(new Error("db down"));
    await expect(getPublishedPrompt("BODY_IMAGE_QUALITY")).resolves.toMatchObject({ source: "default" });
  });

  it("cache 60 วินาที → เรียก DB ครั้งเดียว", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    await getPublishedPrompt("RECOMMENDATION");
    await getPublishedPrompt("RECOMMENDATION");
    expect(db.aiPrompt.findUnique).toHaveBeenCalledTimes(1);
  });
});

describe("checkBodyImage — กติกาแต่ละมุม", () => {
  const ok = {
    is_real_person: true, is_standing_straight: true, no_pose: true, clear_enough: true, head_in_frame: true, feet_in_frame: true,
  };

  it.each([
    ["front", { face_visible: true, both_eyes_visible: true, nose_points_to: "toward_camera", both_shoulders_equal: true }],
    ["back", { face_visible: false, back_of_head_visible: true, nose_points_to: "away_from_camera" }],
    ["left", { face_visible: true, both_eyes_visible: false, nose_points_to: "left" }],
    ["right", { face_visible: true, both_eyes_visible: false, nose_points_to: "right" }],
  ])("มุม %s ถูกต้อง → APPROVED", async (angle, rules) => {
    mockImage();
    generateContent.mockResolvedValue({ text: JSON.stringify({ ...ok, ...rules }) });
    await expect(checkBodyImage("k", "image/png", angle)).resolves.toMatchObject({ status: "APPROVED" });
  });

  it("หันผิดมุม → REJECTED พร้อมคำแนะนำมุมที่ถูก", async () => {
    mockImage();
    generateContent.mockResolvedValue({ text: JSON.stringify({ ...ok, face_visible: true, nose_points_to: "toward_camera" }) });
    const r = await checkBodyImage("k", "image/png", "back");
    expect(r.status).toBe("REJECTED");
    expect(r.reason).toContain("หันหลัง");
  });

  it("หลายข้อไม่ผ่าน → รวมเหตุผลทุกข้อ", async () => {
    mockImage();
    generateContent.mockResolvedValue({ text: JSON.stringify({ is_real_person: false, clear_enough: false }) });
    const r = await checkBodyImage("k", "image/png", "front");
    expect(r.reason).toContain("ไม่พบบุคคล");
    expect(r.reason).toContain("มืดเกินไป");
    expect(r.reason).toContain("ศีรษะ");
  });

  it("ส่งรูปเป็น base64 ให้ Gemini", async () => {
    mockImage();
    generateContent.mockResolvedValue({ text: "{}" });
    await checkBodyImage("k", "image/png", "front");
    const contents = generateContent.mock.calls[0][0].contents;
    expect(contents[0].inlineData).toEqual({ mimeType: "image/png", data: tinyPng.toString("base64") });
  });
});

describe("processProductImageQuality", () => {
  const params = { imageId: "i1", productId: "p1", key: "brand-products/b1/a.png", mimeType: "image/png", view: "FRONT" as const };
  const pass = { product_visible: true, product_complete: true, clear_enough: true, well_lit: true, suitable_for_try_on: true, view_correct: true, detected_view: "FRONT", reason: "ดี" };

  it("ผ่าน → PASSED (อัปเดตเฉพาะรูปที่ยัง PENDING)", async () => {
    mockImage();
    db.product.findUnique.mockResolvedValue({ category: "top" } as any);
    generateContent.mockResolvedValue({ text: JSON.stringify(pass) });
    db.productImage.updateMany.mockResolvedValue({ count: 1 });
    await processProductImageQuality(params);
    const call = db.productImage.updateMany.mock.calls[0][0];
    expect(call.where).toMatchObject({ id: "i1", quality_status: "PENDING" });
    expect(call.data).toMatchObject({ quality_status: "PASSED", quality_reason: "ดี" });
  });

  it("AI บอกว่ามุมไม่ตรง → FAILED", async () => {
    mockImage();
    db.product.findUnique.mockResolvedValue({ category: "top" } as any);
    generateContent.mockResolvedValue({ text: JSON.stringify({ ...pass, detected_view: "BACK" }) });
    db.productImage.updateMany.mockResolvedValue({ count: 1 });
    await processProductImageQuality(params);
    expect(db.productImage.updateMany.mock.calls[0][0].data).toMatchObject({ quality_status: "FAILED" });
  });

  it("accessories → ส่ง product_type = ACCESSORY ใน prompt", async () => {
    mockImage();
    db.product.findUnique.mockResolvedValue({ category: "Accessories" } as any);
    generateContent.mockResolvedValue({ text: JSON.stringify(pass) });
    db.productImage.updateMany.mockResolvedValue({ count: 1 });
    await processProductImageQuality(params);
    const text = generateContent.mock.calls[0][0].contents[1].text as string;
    expect(text).not.toContain("{{product_type}}");
  });

  it("AI ล่ม → FAILED ด้วยเหตุผล 'ระบบขัดข้อง' (กด recheck ได้)", async () => {
    mockImage();
    db.product.findUnique.mockResolvedValue({ category: "top" } as any);
    generateContent.mockRejectedValue(new Error("quota"));
    await expect(processProductImageQuality(params)).rejects.toThrow("quota");
    const reason = db.productImage.updateMany.mock.calls[0][0].data.quality_reason as string;
    expect(isQualitySystemError(reason)).toBe(true);
  });
});

describe("getStylistLooks — AI Mix & Match", () => {
  const p = (id: string, category: string, occasions: string[] = ["Party"]) => ({
    id, name: id, category, gender: "FEMALE", fabric: null, description: null, occasions, seasons: [], price: 100,
    colors: [], images: [{ id: `img-${id}`, s3_key: `${id}.png`, sort_order: 0 }], brand: { brand_name: "S", slug: "s" },
  });
  const setup = (products: any[]) => {
    db.user.findUnique.mockResolvedValue({ gender: "FEMALE" } as any);
    db.bodyType.findUnique.mockResolvedValue({ body_type: "PEAR", description: "สะโพกกว้าง" } as any);
    db.product.findMany.mockResolvedValue(products as any);
    db.aiPrompt.findUnique.mockResolvedValue(null);
  };

  it("รับ 'ทํางาน' (นิคหิต+สระอา) ให้เท่ากับ 'ทำงาน'", async () => {
    setup([]);
    const r = await getStylistLooks("u-norm", "ทํางาน");
    expect(r.occasion).toBe("ทำงาน");
  });

  it("ใช้เฉพาะลุคที่ AI ส่งมาและองค์ประกอบถูก (top+bottom หรือ dress)", async () => {
    setup([p("t1", "top"), p("b1", "bottom"), p("d1", "dress"), p("t2", "top")]);
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        looks: [
          { name: "ลุค 1", reason: "เข้ากัน", product_ids: ["t1", "b1"] },
          { name: "ผิด", reason: "", product_ids: ["t2"] }, // top อย่างเดียว ไม่ครบ
          { name: "ลุค 3", reason: "สวย", product_ids: ["d1"] },
          { name: "ซ้ำ", reason: "", product_ids: ["t1", "b1"] }, // ใช้สินค้าซ้ำ
          { name: "มั่ว", reason: "", product_ids: ["not-exist"] },
        ],
      }),
    });
    const r = await getStylistLooks("u-ai", "เดท");
    expect(r.looks.map((l) => l.name)).toEqual(["ลุค 1", "ลุค 3"]);
    expect(r.looks[0].items[0]).toMatchObject({ id: "t1", image_url: "https://signed.test/t1.png", price: 100 });
    expect(r.notice).toMatch(/ยังไม่พอจัดครบ 3 ลุค/);
  });

  it("AI ล่ม → ใช้กฎสำรอง (เฉพาะสินค้าที่ติดแท็กโอกาสตรง)", async () => {
    setup([p("d1", "dress"), p("t1", "top"), p("b1", "bottom"), p("d2", "dress", [])]);
    generateContent.mockRejectedValue(new Error("down"));
    const r = await getStylistLooks("u-rule", "เดท");
    expect(r.looks.every((l) => l.source === "rule")).toBe(true);
    expect(r.looks.map((l) => l.items.map((i) => i.id))).toEqual([["d1"], ["t1", "b1"]]);
  });

  it("ขอซ้ำใช้ cache, refresh: true เรียก AI ใหม่", async () => {
    setup([p("d1", "dress")]);
    generateContent.mockResolvedValue({ text: JSON.stringify({ looks: [{ name: "A", reason: "", product_ids: ["d1"] }] }) });
    await getStylistLooks("u-cache", "เดท");
    await getStylistLooks("u-cache", "เดท");
    expect(generateContent).toHaveBeenCalledTimes(1);
    await getStylistLooks("u-cache", "เดท", { refresh: true });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("เลือกร้าน → query เฉพาะสินค้าของร้านนั้น", async () => {
    setup([]);
    const r = await getStylistLooks("u-brand", "เที่ยว", { brandId: "b9" });
    expect((db.product.findMany.mock.calls[0][0]!.where as any).brand_id).toBe("b9");
    expect(r.notice).toContain("ในร้านนี้");
  });
});
