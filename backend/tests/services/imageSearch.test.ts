// ค้นหาด้วยรูป (หน้า home): อ่านรูป → คัดสินค้าในร้าน → AI เทียบรูปจริง
import { describe, it, expect, vi } from "vitest";
import { ai } from "../../lib/gemini";
import { s3 } from "../../src/middlewares/upload";
import {
  applyMatches,
  pickCandidates,
  scoreCandidate,
  searchProductsByImage,
} from "../../src/services/imageSearchService";
import { StylistRateLimitError } from "../../src/services/mixAndMatchService";
import { PUBLIC_PRODUCT_WHERE } from "../../src/services/productService";
import { db, tinyPng } from "../helpers";

const generateContent = ai.models.generateContent as unknown as ReturnType<typeof vi.fn>;
const s3Send = s3.send as unknown as ReturnType<typeof vi.fn>;
const mockImage = () => s3Send.mockResolvedValue({ Body: { transformToByteArray: async () => new Uint8Array(tinyPng) } });
const aiJson = (value: unknown) => ({ text: JSON.stringify(value) });

const blackDress = { category: "dress", colors: ["#000000"], keywords: ["ซาติน", "คอวี"] };
const product = (id: string, category: string, hex: string, name = id, extra: Record<string, unknown> = {}) => ({
  id, name, category, fabric: null, description: null,
  colors: [{ hex }],
  images: [{ id: `img-${id}`, s3_key: `products/${id}.jpg` }],
  ...extra,
});
const file = { buffer: Buffer.from(tinyPng), mimetype: "image/png" };
let userSeq = 0;
const newUser = () => `img-user-${++userSeq}`;

describe("imageSearch — ให้คะแนนขั้นคัด", () => {
  it("หมวด + สีตรง ได้คะแนนสูงกว่าหมวดตรงแต่สีไกล", () => {
    const close = scoreCandidate(blackDress, product("a", "dress", "#0a0a0a"));
    const far = scoreCandidate(blackDress, product("b", "dress", "#ffffff"));
    expect(close).toBeGreaterThan(far);
    expect(close).toBeGreaterThanOrEqual(80);
  });

  it("คำบอกลักษณะในชื่อ/คำอธิบายช่วยเพิ่มคะแนน", () => {
    const plain = scoreCandidate(blackDress, product("a", "dress", "#000000"));
    const satin = scoreCandidate(blackDress, product("b", "dress", "#000000", "เดรสซาตินคอวี"));
    expect(satin - plain).toBe(10);
  });

  it("กางเกง ↔ กระโปรง นับว่าใกล้เคียงครึ่งหนึ่ง", () => {
    const attrs = { category: "skirt", colors: [], keywords: [] };
    expect(scoreCandidate(attrs, product("a", "bottom", "#000000"))).toBe(25);
    expect(scoreCandidate(attrs, product("b", "top", "#000000"))).toBe(0);
  });

  it("pickCandidates ตัดคะแนนต่ำทิ้ง และเรียงจากใกล้เคียงสุด", () => {
    const list = [
      product("top-red", "top", "#ff0000"),
      product("dress-white", "dress", "#ffffff"),
      product("dress-black", "dress", "#000000"),
    ];
    expect(pickCandidates(blackDress, list).map((p) => p.id)).toEqual(["dress-black", "dress-white"]);
  });
});

describe("imageSearch — เรียงด้วยคะแนนเทียบรูป", () => {
  const items = ["a", "b", "c", "d"];

  it("เรียงตามคะแนน ตัดที่ต่ำกว่า 60 และทิ้งหมายเลขที่ไม่มีจริง/ซ้ำ", () => {
    const matches = [
      { index: 1, score: 65 },
      { index: 3, score: 95 },
      { index: 2, score: 40 },
      { index: 9, score: 99 },
      { index: 0, score: 99 },
      { index: 3, score: 70 },
    ];
    expect(applyMatches(items, matches)).toEqual(["c", "a"]);
  });

  it("AI ตอบผิดรูปแบบ → ไม่มีผล", () => {
    expect(applyMatches(items, "oops")).toEqual([]);
    expect(applyMatches(items, undefined)).toEqual([]);
  });
});

describe("imageSearch — searchProductsByImage", () => {
  it("ใช้เฉพาะสินค้าที่ลูกค้าเห็นได้ และเรียงตามความเหมือนจากรูปจริง", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    db.product.findMany.mockResolvedValue([
      product("p1", "dress", "#000000"),
      product("p2", "dress", "#111111"),
      product("p3", "top", "#ff0000"),
    ] as any);
    mockImage();
    generateContent
      .mockResolvedValueOnce(aiJson({ is_clothing: true, ...blackDress }))
      .mockResolvedValueOnce(aiJson({ matches: [{ index: 1, score: 70 }, { index: 2, score: 92 }] }));

    const result = await searchProductsByImage(newUser(), file);

    expect(result.product_ids).toEqual(["p2", "p1"]);
    expect(result.attributes).toMatchObject({ category: "dress", colors: ["#000000"] });
    expect(db.product.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: PUBLIC_PRODUCT_WHERE }));
    // ส่งรูปลูกค้า + รูปผู้สมัคร 2 ชิ้น (ชิ้นเสื้อแดงถูกคัดออกตั้งแต่ขั้นคัด)
    const parts = generateContent.mock.calls[1][0].contents;
    expect(parts.filter((part: any) => part.inlineData)).toHaveLength(3);
  });

  it("เลือกร้าน → ค้นเฉพาะสินค้าของร้านนั้น", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    db.product.findMany.mockResolvedValue([] as any);
    generateContent.mockResolvedValueOnce(aiJson({ is_clothing: true, ...blackDress }));

    const result = await searchProductsByImage(newUser(), file, { brandId: "b1" });

    expect(result.product_ids).toEqual([]);
    expect(db.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ...PUBLIC_PRODUCT_WHERE, brand_id: "b1" } }),
    );
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("รูปไม่มีเสื้อผ้า → ไม่พบสินค้า และไม่ค้น DB", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    generateContent.mockResolvedValueOnce(aiJson({ is_clothing: false, category: "unknown", colors: [], keywords: [] }));

    const result = await searchProductsByImage(newUser(), file);

    expect(result).toEqual({ product_ids: [], attributes: null, reason: "NOT_CLOTHING" });
    expect(db.product.findMany).not.toHaveBeenCalled();
  });

  it("เป็นเสื้อผ้าแต่ร้านไม่มีของคล้าย → reason NO_MATCH", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    db.product.findMany.mockResolvedValue([product("p1", "top", "#ff0000")] as any);
    generateContent.mockResolvedValueOnce(aiJson({ is_clothing: true, ...blackDress }));

    const result = await searchProductsByImage(newUser(), file);

    expect(result).toMatchObject({ product_ids: [], reason: "NO_MATCH" });
  });

  it("AI อ่านรูปไม่สำเร็จ → 502 และคืนโควตา (ลองใหม่ได้เกิน 5 ครั้ง)", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    generateContent.mockRejectedValue(new Error("down"));
    const userId = newUser();
    for (let i = 0; i < 7; i++) {
      await expect(searchProductsByImage(userId, file)).rejects.toMatchObject({ status: 502 });
    }
  });

  it("AI เทียบรูปล่ม → ใช้ลำดับจากขั้นคัดแทน", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    db.product.findMany.mockResolvedValue([
      product("p1", "dress", "#ffffff"),
      product("p2", "dress", "#000000"),
    ] as any);
    mockImage();
    generateContent
      .mockResolvedValueOnce(aiJson({ is_clothing: true, ...blackDress }))
      .mockRejectedValueOnce(new Error("gemini down"));

    const result = await searchProductsByImage(newUser(), file);

    expect(result.product_ids).toEqual(["p2", "p1"]);
  });

  it("แสดงไม่เกิน 12 ชิ้น", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    db.product.findMany.mockResolvedValue(
      Array.from({ length: 15 }, (_, i) => product(`p${i}`, "dress", "#000000")) as any,
    );
    mockImage();
    generateContent
      .mockResolvedValueOnce(aiJson({ is_clothing: true, ...blackDress }))
      .mockResolvedValueOnce(aiJson({ matches: Array.from({ length: 15 }, (_, i) => ({ index: i + 1, score: 90 })) }));

    const result = await searchProductsByImage(newUser(), file);

    expect(result.product_ids).toHaveLength(12);
  });

  it("ค้นหาครั้งที่ 6 ภายใน 1 นาที → เกินโควตา ไม่เรียก AI", async () => {
    db.aiPrompt.findUnique.mockResolvedValue(null);
    generateContent.mockResolvedValue(aiJson({ is_clothing: false, category: "unknown", colors: [], keywords: [] }));
    const userId = newUser();
    for (let i = 0; i < 5; i++) await searchProductsByImage(userId, file);
    generateContent.mockClear();

    await expect(searchProductsByImage(userId, file)).rejects.toBeInstanceOf(StylistRateLimitError);
    expect(generateContent).not.toHaveBeenCalled();
  });
});
