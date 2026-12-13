// ค้นหาด้วยรูป (หน้า home) — ผลลัพธ์เป็นสินค้าที่ลูกค้าเห็นได้จริงในร้านเท่านั้น
// 1) AI อ่านรูป (prompt IMAGE_SEARCH) → ประเภท / สี / คำบอกลักษณะ
// 2) คัดสินค้าในร้านด้วยข้อมูลจริง (ไม่เรียก AI) → ผู้สมัคร CANDIDATE_LIMIT ชิ้น
// 3) AI เทียบรูปจริง (prompt IMAGE_SEARCH_RERANK) → เรียงตามความเหมือน ตัดที่ไม่คล้ายทิ้ง
import { ai, isGeminiEnabled } from "../../lib/gemini";
import { prisma } from "../../lib/prisma";
import { createUserQuota } from "../middlewares/rateLimit";
import { imageMimeFromKey, loadImageBuffer, shrinkForAi } from "../utils/imageUtils";
import { composePromptText, getPublishedPrompt, jsonGenerationConfig } from "./aiPromptRuntime";
import { AI_QUOTA_LIMITS, consumeAiQuota, StylistError } from "./mixAndMatchService";
import { PUBLIC_PRODUCT_WHERE, publicProductImageSelect } from "./productService";

/** จำนวนผู้สมัครที่ส่งให้ AI เทียบรูป — มากขึ้น = แม่นขึ้นแต่ช้าและแพงขึ้น */
const CANDIDATE_LIMIT = 20;
/** จำนวนผลลัพธ์สูงสุดที่แสดง */
const RESULT_LIMIT = 12;
/** คะแนนขั้นคัด (0–100) ขั้นต่ำที่ถือว่าใกล้เคียง */
const MIN_CANDIDATE_SCORE = 30;
/** คะแนนความเหมือนจาก AI (0–100) ขั้นต่ำที่แสดง */
const MIN_MATCH_SCORE = 60;

const CATEGORIES = new Set(["top", "bottom", "skirt", "dress", "set", "accessories"]);

export type ImageSearchAttributes = { category: string; colors: string[]; keywords: string[] };

/** ไม่มีผลเพราะอะไร — NOT_CLOTHING = รูปไม่มีเสื้อผ้า, NO_MATCH = ร้านไม่มีของที่คล้าย, null = พบสินค้า */
export type ImageSearchEmptyReason = "NOT_CLOTHING" | "NO_MATCH" | null;

export type ImageSearchResult = {
  product_ids: string[];
  attributes: ImageSearchAttributes | null;
  reason: ImageSearchEmptyReason;
};

// โควตาเดียวกับ Mix & Match แต่นับแยก (ค้นหา 1 ครั้ง = นับ 1)
const searchQuota = createUserQuota(AI_QUOTA_LIMITS);

const loadCandidates = (brandId: string | null) =>
  prisma.product.findMany({
    where: { ...PUBLIC_PRODUCT_WHERE, ...(brandId ? { brand_id: brandId } : {}) },
    select: {
      id: true,
      name: true,
      category: true,
      fabric: true,
      description: true,
      colors: { select: { hex: true } },
      images: { ...publicProductImageSelect, take: 1 },
    },
  });

type Candidate = Awaited<ReturnType<typeof loadCandidates>>[number];

// ---------- ขั้น 1: อ่านรูป ----------

const toAttributes = (raw: Record<string, unknown>): ImageSearchAttributes | null => {
  if (raw.is_clothing !== true) return null;
  const category = String(raw.category ?? "").trim().toLowerCase();
  const strings = (value: unknown) =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  return {
    category: CATEGORIES.has(category) ? category : "unknown",
    colors: strings(raw.colors)
      .map((hex) => hex.trim().replace(/^#?/, "#").toLowerCase())
      .filter((hex) => /^#[0-9a-f]{6}$/.test(hex))
      .slice(0, 3),
    keywords: strings(raw.keywords)
      .map((word) => word.trim().toLowerCase())
      .filter((word) => word.length > 0 && word.length <= 40)
      .slice(0, 8),
  };
};

const describeImage = async (image: { data: string; mimeType: string }) => {
  const runtime = await getPublishedPrompt("IMAGE_SEARCH");
  const response = await ai.models.generateContent({
    model: runtime.model,
    contents: [{ inlineData: image }, { text: composePromptText(runtime, {}) }],
    config: jsonGenerationConfig(runtime),
  });
  return toAttributes(JSON.parse(response.text ?? "{}"));
};

// ---------- ขั้น 2: คัดผู้สมัครด้วยข้อมูลสินค้าจริง ----------

const hexToRgb = (hex: string | null) => {
  const match = hex?.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!match) return null;
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const colorDistance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** คะแนนความใกล้เคียง 0–100: หมวด 50 + สี 35 + คำบอกลักษณะ 15 */
export const scoreCandidate = (attrs: ImageSearchAttributes, product: Pick<Candidate, "name" | "category" | "fabric" | "description" | "colors">) => {
  const category = product.category?.trim().toLowerCase();
  let score = 0;
  if (attrs.category !== "unknown") {
    if (category === attrs.category) score += 50;
    else if (["bottom", "skirt"].includes(category) && ["bottom", "skirt"].includes(attrs.category)) score += 25;
  }

  const wanted = attrs.colors.map(hexToRgb).filter((rgb): rgb is number[] => rgb !== null);
  const owned = product.colors.map((color) => hexToRgb(color.hex)).filter((rgb): rgb is number[] => rgb !== null);
  if (wanted.length > 0 && owned.length > 0) {
    const nearest = Math.min(...wanted.flatMap((w) => owned.map((o) => colorDistance(w, o))));
    score += Math.round(35 * Math.max(0, 1 - nearest / 200));
  }

  const text = [product.name, product.description, product.fabric].join(" ").toLowerCase();
  const hits = attrs.keywords.filter((word) => text.includes(word)).length;
  score += Math.min(3, hits) * 5;

  return score;
};

/** สินค้าที่ผ่านเกณฑ์ เรียงจากใกล้เคียงสุด */
export const pickCandidates = <T extends Pick<Candidate, "name" | "category" | "fabric" | "description" | "colors">>(
  attrs: ImageSearchAttributes,
  products: T[],
) =>
  products
    .map((product) => ({ product, score: scoreCandidate(attrs, product) }))
    .filter(({ score }) => score >= MIN_CANDIDATE_SCORE)
    .sort((a, b) => b.score - a.score)
    .map(({ product }) => product);

// ---------- ขั้น 3: เทียบรูปจริง ----------

/** เรียงผู้สมัครตามคะแนน AI — ใช้เฉพาะหมายเลขที่มีจริง, ตัดคะแนนต่ำ, ไม่ซ้ำ */
export const applyMatches = <T>(candidates: T[], rawMatches: unknown): T[] => {
  const matches = Array.isArray(rawMatches) ? rawMatches : [];
  const scoreByIndex = new Map<number, number>();
  for (const match of matches) {
    const index = Number(match?.index);
    const score = Number(match?.score);
    if (!Number.isInteger(index) || index < 1 || index > candidates.length || !Number.isFinite(score)) continue;
    if (score < MIN_MATCH_SCORE || scoreByIndex.has(index)) continue;
    scoreByIndex.set(index, score);
  }
  return [...scoreByIndex]
    .sort((a, b) => b[1] - a[1])
    .map(([index]) => candidates[index - 1]);
};

const rerankByImage = async (image: { data: string; mimeType: string }, candidates: Candidate[]) => {
  // โหลดรูปแรก (ผ่าน QC) ของผู้สมัคร แล้วย่อ — โหลดไม่ได้ก็ข้ามชิ้นนั้น
  const loaded = await Promise.all(
    candidates.map(async (product) => {
      const key = product.images[0]?.s3_key;
      const mimeType = key ? imageMimeFromKey(key) : undefined;
      if (!key || !mimeType) return null;
      try {
        return { product, image: await shrinkForAi(await loadImageBuffer(key), mimeType) };
      } catch {
        return null;
      }
    }),
  );
  const withImages = loaded.filter((item): item is NonNullable<typeof item> => item !== null);
  if (withImages.length === 0) return [];

  const runtime = await getPublishedPrompt("IMAGE_SEARCH_RERANK");
  const response = await ai.models.generateContent({
    model: runtime.model,
    contents: [
      { text: "รูปที่ลูกค้าอัปโหลด:" },
      { inlineData: image },
      ...withImages.flatMap((item, i) => [{ text: `สินค้าหมายเลข ${i + 1}:` }, { inlineData: item.image }]),
      { text: composePromptText(runtime, { candidate_count: String(withImages.length) }) },
    ],
    config: jsonGenerationConfig(runtime),
  });
  const parsed = JSON.parse(response.text ?? "{}");
  return applyMatches(
    withImages.map((item) => item.product),
    parsed?.matches,
  );
};

// ---------- รวม ----------

export const searchProductsByImage = async (
  userId: string,
  file: { buffer: Buffer; mimetype: string },
  options: { brandId?: string | null } = {},
): Promise<ImageSearchResult> => {
  if (!isGeminiEnabled) {
    throw new StylistError("ระบบค้นหาด้วยรูปยังไม่พร้อมใช้งาน", 503);
  }
  // อ่านรูป + เทียบรูป = เรียก AI 2 ครั้ง (ไม่ได้เทียบรูป → คืนเพดานรวม 1 ครั้ง)
  const refund = consumeAiQuota(searchQuota, userId, { action: "ค้นหาด้วยรูป", calls: 2 });
  const skipRerank = () => refund({ user: false, calls: 1 });

  const image = await shrinkForAi(file.buffer, file.mimetype);

  let attributes: ImageSearchAttributes | null;
  try {
    attributes = await describeImage(image);
  } catch (error) {
    // AI อ่านรูปไม่สำเร็จ → คืนโควตาทั้งหมด
    console.error("[image-search] describe failed:", error);
    refund();
    throw new StylistError("อ่านรูปไม่สำเร็จ กรุณาลองใหม่", 502);
  }
  // รูปไม่มีเสื้อผ้า → ไม่พบสินค้า
  if (!attributes) {
    skipRerank();
    return { product_ids: [], attributes: null, reason: "NOT_CLOTHING" };
  }

  const candidates = pickCandidates(attributes, await loadCandidates(options.brandId?.trim() || null)).slice(
    0,
    CANDIDATE_LIMIT,
  );
  if (candidates.length === 0) {
    skipRerank();
    return { product_ids: [], attributes, reason: "NO_MATCH" };
  }

  let ranked: Candidate[];
  try {
    ranked = await rerankByImage(image, candidates);
  } catch (error) {
    // AI เทียบรูปล่ม → ใช้ลำดับจากขั้นคัด (ยังเป็นสินค้าที่ใกล้เคียง)
    console.error("[image-search] rerank failed:", error);
    ranked = candidates;
  }

  const productIds = ranked.slice(0, RESULT_LIMIT).map((product) => product.id);
  return { product_ids: productIds, attributes, reason: productIds.length > 0 ? null : "NO_MATCH" };
};
