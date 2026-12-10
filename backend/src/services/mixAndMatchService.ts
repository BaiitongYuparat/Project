// AI Mix & Match — จับคู่สินค้าจากร้านค้าเป็นลุคตามโอกาส + รูปร่างของผู้ใช้ (ไม่จำกัดจำนวน — ได้เท่าที่จับคู่ได้จริง, หน้าเว็บแบ่งหน้าละ 6)
// prompt มาจาก DB (key MIX_AND_MATCH — Super Admin แก้ได้) fallback ค่าเริ่มต้นใน aiPromptDefaults
import { ai, isGeminiEnabled } from "../../lib/gemini";
import { prisma } from "../../lib/prisma";
import { composePromptText, getPublishedPrompt } from "./aiPromptRuntime";
import { publicProductImageSelect, withProductImageUrls } from "./productService";

/** โอกาสที่หน้า AI Stylist ให้เลือก → ค่า occasions ของสินค้า (ProductOption OCCASION) */
// key ใช้สระ "ำ" (U+0E33) — normalizeOccasion แปลง "ํา" (นิคหิต+สระอา ที่บางที่พิมพ์มา) ให้ตรงกัน
export const OCCASION_MAP: Record<string, string[]> = {
  "ทำงาน": ["Work"], // ทำงาน
  "เดท": ["Party", "Casual"],
  "งานแต่ง": ["Formal"],
  "เที่ยว": ["Travel", "Casual"],
};

export const STYLIST_OCCASIONS = Object.keys(OCCASION_MAP);

const normalizeOccasion = (value: string) =>
  value.normalize("NFC").replace(/ํา/g, "ำ").trim();

// ไม่จำกัดจำนวนลุค — ได้เท่าที่เสื้อผ้าจับคู่ได้จริงตามโอกาส (หน้าเว็บแบ่งหน้าละ 6 ลุค)
// AI ตอบได้ครั้งละจำกัด → สินค้าเยอะแบ่งเป็นชุดละ BATCH_SIZE ชิ้น เรียกขนานทีละ BATCH_CONCURRENCY ชุด
const BATCH_SIZE = 60;
const BATCH_CONCURRENCY = 3;
const MAX_ACCESSORIES = 2;
const CACHE_TTL_MS = 30 * 60_000;

// ชิ้นที่ใส่ได้ครบทั้งตัว (ไม่ต้องมี top/bottom)
const FULL_BODY = new Set(["dress", "set"]);

export class StylistError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export type StylistLookItem = {
  id: string;
  name: string;
  category: string;
  price: number | null;
  image_url: string | null;
  brand_name: string;
  brand_slug: string | null;
};

export type StylistLook = {
  name: string;
  reason: string;
  items: StylistLookItem[];
  source: "ai" | "rule";
};

export type StylistLooksResult = {
  occasion: string;
  body_type: string;
  looks: StylistLook[];
  /** ข้อความแจ้งผู้ใช้ เช่น ยังไม่มีสินค้าที่เหมาะเลย */
  notice: string | null;
};

type Candidate = Awaited<ReturnType<typeof loadCandidates>>[number];

type PickedLook = { name: string; reason: string; items: Candidate[]; source: "ai" | "rule" };

// cache เฉพาะผลการจับคู่ — ไม่ cache URL รูป เพราะ presigned URL หมดอายุได้
const cache = new Map<string, { picked: PickedLook[]; expiresAt: number }>();

const loadCandidates = async (
  gender: "MALE" | "FEMALE" | null,
  occasionValues: string[],
  brandId: string | null
) => {
  const products = await prisma.product.findMany({
    where: {
      is_active: true,
      brand: { status: "APPROVED" },
      // เลือกร้านไว้ (จากหน้า home) → จับคู่เฉพาะสินค้าของร้านนั้น
      ...(brandId ? { brand_id: brandId } : {}),
      images: { some: { quality_status: "PASSED" } },
      ...(gender ? { gender: { in: [gender, "UNISEX"] } } : {}),
    },
    select: {
      id: true,
      name: true,
      category: true,
      gender: true,
      fabric: true,
      description: true,
      occasions: true,
      seasons: true,
      price: true,
      colors: { select: { name: true } },
      images: publicProductImageSelect,
      brand: { select: { brand_name: true, slug: true } },
    },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
  });

  // สินค้าที่ตรงโอกาส + สินค้าที่ยังไม่ติดแท็กโอกาส (ให้ AI ตัดสินจากชื่อ/คำอธิบาย)
  // สินค้าที่ติดแท็กโอกาสอื่นไม่เอามา
  const matches = products.filter((p) =>
    p.occasions.some((o) => occasionValues.includes(o))
  );
  const untagged = products.filter((p) => p.occasions.length === 0);

  return [...matches, ...untagged];
};

/** key ของลุคทั้งชุด — ชิ้นเดียวกันใช้ซ้ำข้ามลุคได้ แต่ลุคที่ชิ้นเหมือนกันทั้งชุดนับเป็นลุคเดียว */
const lookKeyOf = (items: { id: string }[]) =>
  items
    .map((item) => item.id)
    .sort()
    .join("|");

/**
 * แบ่งสินค้าเป็นชุดละ ~BATCH_SIZE ชิ้น โดยกระจายแต่ละหมวดเท่าๆ กัน
 * ให้ทุกชุดมีทั้งเสื้อ/ท่อนล่าง/เดรส/accessories พอจับคู่กันได้
 */
const splitIntoBatches = (candidates: Candidate[]): Candidate[][] => {
  const batchCount = Math.max(1, Math.ceil(candidates.length / BATCH_SIZE));
  if (batchCount === 1) return [candidates];

  const batches: Candidate[][] = Array.from({ length: batchCount }, () => []);
  const byCategory = new Map<string, Candidate[]>();
  for (const product of candidates) {
    const group = byCategory.get(product.category) ?? [];
    group.push(product);
    byCategory.set(product.category, group);
  }

  // round-robin ทีละหมวด — หมวดที่มีน้อยกว่าจำนวนชุดยังกระจายไปชุดต่างๆ ไม่กองอยู่ชุดแรก
  let cursor = 0;
  for (const group of byCategory.values()) {
    for (const product of group) {
      batches[cursor % batchCount].push(product);
      cursor++;
    }
  }
  return batches.filter((batch) => batch.length > 0);
};

/** รันงานแบบจำกัดจำนวนที่ทำพร้อมกัน — กันยิง AI พร้อมกันทีเดียวหลายสิบครั้ง */
const runLimited = async <T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> => {
  const results: R[] = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(lanes);
  return results;
};

/** ตรวจองค์ประกอบลุค: (top + bottom) หรือ (dress/set 1 ชิ้น) + accessories ≤ 2 */
const isValidLook = (items: Candidate[]) => {
  const count = (category: string) =>
    items.filter((item) => item.category === category).length;
  const fullBody = items.filter((item) => FULL_BODY.has(item.category)).length;
  const accessories = count("accessories");
  const known = fullBody + count("top") + count("bottom") + accessories;

  if (known !== items.length || accessories > MAX_ACCESSORIES) return false;
  if (fullBody === 1) return count("top") === 0 && count("bottom") === 0;
  return fullBody === 0 && count("top") === 1 && count("bottom") === 1;
};

const toItem = (product: Candidate, imageUrl: string | null): StylistLookItem => ({
  id: product.id,
  name: product.name,
  category: product.category,
  price: product.price === null ? null : Number(product.price),
  image_url: imageUrl,
  brand_name: product.brand.brand_name,
  brand_slug: product.brand.slug,
});

const askAI = async (
  candidates: Candidate[],
  vars: Record<string, string>
): Promise<{ name: string; reason: string; product_ids: string[] }[]> => {
  if (!isGeminiEnabled) return [];

  const runtime = await getPublishedPrompt("MIX_AND_MATCH");
  const products = candidates.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    gender: p.gender,
    colors: p.colors.map((c) => c.name),
    fabric: p.fabric ?? undefined,
    // ทรง/คัตติ้งมักอยู่ในคำอธิบาย — AI ใช้ตัดสินว่าเหมาะกับรูปร่างไหม
    description: p.description?.trim().slice(0, 200) || undefined,
    occasions: p.occasions,
    seasons: p.seasons,
    price: p.price === null ? undefined : Number(p.price),
  }));

  const response = await ai.models.generateContent({
    model: runtime.model,
    contents: [
      { text: composePromptText(runtime, { ...vars, products: JSON.stringify(products) }) },
    ],
    config: {
      responseMimeType: "application/json",
      temperature: runtime.temperature,
      maxOutputTokens: runtime.max_output_tokens,
      ...(runtime.response_schema ? { responseSchema: runtime.response_schema } : {}),
    } as never,
  });

  const parsed = JSON.parse(response.text ?? "{}");
  return Array.isArray(parsed?.looks) ? parsed.looks : [];
};

/**
 * ลุคสำรองตอน AI ใช้งานไม่ได้ (ล่ม/ไม่มี API key) — กฎไม่รู้เรื่องรูปร่าง
 * จึงใช้เฉพาะสินค้าที่ร้านติดแท็กโอกาสตรงเท่านั้น
 * dress/set 1 ชิ้น = 1 ลุค + เสื้อ × ท่อนล่าง ทุกคู่ (ชิ้นซ้ำข้ามลุคได้)
 */
const buildRuleLooks = (candidates: Candidate[], occasionValues: string[]) => {
  const tagged = (category: string) =>
    candidates.filter(
      (p) => p.category === category && p.occasions.some((o) => occasionValues.includes(o))
    );
  const looks: Candidate[][] = [...tagged("dress"), ...tagged("set")].map((piece) => [piece]);

  const bottoms = tagged("bottom");
  for (const top of tagged("top")) {
    for (const bottom of bottoms) looks.push([top, bottom]);
  }

  return looks;
};

export const getStylistLooks = async (
  userId: string,
  occasion: string,
  options: { refresh?: boolean; brandId?: string | null } = {}
): Promise<StylistLooksResult> => {
  occasion = normalizeOccasion(occasion);
  const occasionValues = OCCASION_MAP[occasion];
  if (!occasionValues) {
    throw new StylistError(`occasion ต้องเป็นหนึ่งใน: ${STYLIST_OCCASIONS.join(", ")}`);
  }

  const [user, bodyType] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { gender: true } }),
    prisma.bodyType.findUnique({ where: { user_id: userId } }),
  ]);

  if (!bodyType) {
    throw new StylistError("กรุณาวิเคราะห์รูปร่างก่อนรับลุคแนะนำ");
  }

  const brandId = options.brandId?.trim() || null;
  const cacheKey = `${userId}:${occasion}:${bodyType.body_type}:${brandId ?? "all"}`;
  const cached = cache.get(cacheKey);
  const gender =
    user?.gender === "MALE" || user?.gender === "FEMALE" ? user.gender : null;

  let picked: PickedLook[];
  if (!options.refresh && cached && cached.expiresAt > Date.now()) {
    picked = cached.picked;
  } else {
    picked = await pickLooks(occasion, occasionValues, gender, bodyType, brandId);
    cache.set(cacheKey, { picked, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  // สร้าง URL รูปเฉพาะสินค้าที่ถูกเลือก (รูปแรกที่ผ่าน QC) — ชิ้นเดียวอยู่หลายลุค presign ครั้งเดียว
  const uniqueProducts = [
    ...new Map(picked.flatMap((look) => look.items).map((p) => [p.id, p])).values(),
  ];
  const withUrls = await withProductImageUrls(uniqueProducts);
  const imageById = new Map(withUrls.map((p) => [p.id, p.images[0]?.image_url ?? null]));

  const looks: StylistLook[] = picked.map((look) => ({
    name: look.name,
    reason: look.reason,
    source: look.source,
    items: look.items.map((p) => toItem(p, imageById.get(p.id) ?? null)),
  }));

  return {
    occasion,
    body_type: bodyType.body_type,
    looks,
    notice:
      looks.length === 0
        ? `ยังไม่มีสินค้าที่เหมาะกับโอกาส${occasion}และรูปร่างของคุณ${brandId ? "ในร้านนี้" : "ในร้านค้า"}`
        : null,
  };
};

/**
 * ให้ AI จับคู่ทุกลุคที่เหมาะจริง (ไม่จำกัดจำนวน) → ตรวจผล → ตัดลุคที่ซ้ำทั้งชุด
 * สินค้าเยอะ → แบ่งชุดเรียก AI หลายครั้ง ชุดไหนล่มข้ามชุดนั้น
 * ใช้กฎสำรองเฉพาะตอน AI ใช้งานไม่ได้ทุกชุด
 */
const pickLooks = async (
  occasion: string,
  occasionValues: string[],
  gender: "MALE" | "FEMALE" | null,
  bodyType: { body_type: string; description: string | null },
  brandId: string | null
): Promise<PickedLook[]> => {
  const candidates = await loadCandidates(gender, occasionValues, brandId);
  if (candidates.length === 0) return [];
  const byId = new Map(candidates.map((p) => [p.id, p]));

  const seen = new Set<string>();
  const picked: PickedLook[] = [];
  const vars = {
    occasion,
    gender: gender ?? "ไม่ระบุ",
    body_type: bodyType.body_type,
    body_description: bodyType.description ?? "",
  };

  let anyBatchSucceeded = false;
  if (isGeminiEnabled) {
    const batchResults = await runLimited(
      splitIntoBatches(candidates),
      BATCH_CONCURRENCY,
      async (batch) => {
        try {
          const looks = await askAI(batch, vars);
          anyBatchSucceeded = true;
          return looks;
        } catch (error) {
          // AI ล่ม/ตอบไม่ครบ (เช่น เกิน output tokens) เฉพาะชุดนี้ → ข้าม ชุดอื่นยังใช้ได้
          console.error("[mixAndMatch] AI batch failed:", error);
          return [];
        }
      }
    );

    for (const look of batchResults.flat()) {
      const ids: string[] = Array.isArray(look?.product_ids) ? look.product_ids : [];
      const items = [...new Set(ids)]
        .map((id) => byId.get(id))
        .filter((p): p is Candidate => !!p);

      if (!isValidLook(items)) continue;
      const key = lookKeyOf(items);
      if (seen.has(key)) continue;

      seen.add(key);
      picked.push({
        name: String(look.name ?? "").trim() || `ลุค${occasion}`,
        reason: String(look.reason ?? "").trim(),
        items,
        source: "ai",
      });
    }
  }

  // AI ตอบได้อย่างน้อย 1 ชุด = เชื่อผล AI (ได้น้อย/ไม่ได้เลย = ไม่มีของที่เหมาะจริง ไม่เติมของไม่เหมาะ)
  if (anyBatchSucceeded) return picked;

  // AI ใช้ไม่ได้ทั้งหมด → กฎสำรอง
  return buildRuleLooks(candidates, occasionValues).map((items, index) => ({
    name: `ลุค${occasion} ${index + 1}`,
    reason: `จับคู่จากสินค้าที่ร้านระบุว่าเหมาะกับโอกาส${occasion} (ระบบ AI ไม่พร้อมใช้งานชั่วคราว)`,
    items,
    source: "rule" as const,
  }));
};
