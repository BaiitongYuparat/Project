/**
 * ตรรกะโหมด "เลือกทีละชิ้น" — ฟังก์ชันล้วน ไม่มีข้อมูลสินค้า/ร้านค้าเขียนตายตัว
 * ลำดับการกรอง: occasion → category → shop → sort
 */
import type { StylistProduct } from "../../../../../services/stylistService";
import type { DressFormZone } from "../DressForm";
import type { StyleGuide } from "./styleGuide";

export type StylistMode = "auto" | "pick";
export type PickerCategory = "all" | "top" | "outerwear" | "bottom" | "skirt" | "dress" | "set";
export type PickerSort = "fit" | "price_asc" | "price_desc";

/** state ทั้งหมดของส่วนนี้อยู่ที่เดียว */
export type StylistPickerState = {
  occasion: string;
  mode: StylistMode;
  category: PickerCategory;
  /** "all" = ทุกร้านค้า */
  shopId: string;
  sort: PickerSort;
};

export type PickerAction =
  /** products = สินค้าที่โหลดแล้ว (null = ยังไม่โหลด) — ใช้เช็คว่าร้านที่เลือกค้างไว้ยังมีของในโอกาสใหม่ไหม */
  | { type: "occasion"; occasion: string; products: StylistProduct[] | null }
  | { type: "mode"; mode: StylistMode }
  | { type: "category"; category: PickerCategory }
  | { type: "shop"; shopId: string }
  | { type: "sort"; sort: PickerSort }
  /** สินค้าโหลดเสร็จ — ร้านที่ค้างไว้ไม่มีของในโอกาสนี้ → กลับเป็นทุกร้าน */
  | { type: "productsLoaded"; products: StylistProduct[] };

export const PICKER_CATEGORIES: { key: PickerCategory; label: string }[] = [
  { key: "all", label: "ทั้งหมด" },
  { key: "top", label: "เสื้อ" },
  { key: "outerwear", label: "เสื้อคลุม-สูท" },
  { key: "bottom", label: "กางเกง" },
  { key: "skirt", label: "กระโปรง" },
  { key: "dress", label: "เดรส" },
  { key: "set", label: "เซ็ต" },
];

export const PICKER_SORTS: { key: PickerSort; label: string }[] = [
  { key: "fit", label: "ความเหมาะสม" },
  { key: "price_asc", label: "ราคาต่ำ → สูง" },
  { key: "price_desc", label: "ราคาสูง → ต่ำ" },
];

/** โซนบนหุ่นที่สัมพันธ์กับหมวด (ไฮไลต์ตอน hover การ์ด) */
export type BodyZone = DressFormZone;

// ค่า category จาก DB → หมวดในหน้านี้ (หมวดอื่น เช่น accessories ไม่แสดงในส่วนนี้)
const CATEGORY_ALIASES: Record<string, Exclude<PickerCategory, "all">> = {
  top: "top",
  outerwear: "outerwear",
  jacket: "outerwear",
  coat: "outerwear",
  suit: "outerwear",
  blazer: "outerwear",
  bottom: "bottom",
  pants: "bottom",
  skirt: "skirt",
  dress: "dress",
  set: "set",
};

export const toPickerCategory = (category: string): Exclude<PickerCategory, "all"> | null =>
  CATEGORY_ALIASES[category.trim().toLowerCase()] ?? null;

export const zoneOf = (category: string): BodyZone | null => {
  const key = toPickerCategory(category);
  if (key === "top" || key === "outerwear") return "upper";
  if (key === "bottom" || key === "skirt") return "lower";
  if (key === "dress" || key === "set") return "full";
  return null;
};

/** "ทํางาน" (นิคหิต + สระอา) กับ "ทำงาน" (สระอำ) ให้เป็นค่าเดียวกัน */
export const normalizeOccasion = (value: string) =>
  value.normalize("NFC").replace(/ํา/g, "ำ").trim();

/** สินค้าที่ร้านติดแท็กโอกาสนี้ตรง */
export const isOccasionTagged = (product: StylistProduct, occasion: string) => {
  const target = normalizeOccasion(occasion);
  return product.occasion_keys.some((key) => normalizeOccasion(key) === target);
};

/**
 * ขั้นที่ 1: occasion — แท็กตรง + ชิ้นที่ร้านยังไม่ติดแท็กโอกาสเลย (กติกาเดียวกับ Mix & Match)
 * ชิ้นที่ติดแท็กโอกาสอื่นไม่เอามา, หมวดที่ไม่อยู่ในรายการก็ไม่เอามา
 */
export const filterByOccasion = (products: StylistProduct[], occasion: string) =>
  products.filter(
    (product) =>
      toPickerCategory(product.category) !== null &&
      (product.occasions.length === 0 || isOccasionTagged(product, occasion)),
  );

/** จำนวนชิ้นต่อหมวด — นับจากสินค้าในโอกาสที่เลือกอยู่ */
export const countByCategory = (occasionProducts: StylistProduct[]) => {
  const counts = Object.fromEntries(
    PICKER_CATEGORIES.map(({ key }) => [key, 0]),
  ) as Record<PickerCategory, number>;

  for (const product of occasionProducts) {
    const key = toPickerCategory(product.category);
    if (!key) continue;
    counts[key] += 1;
    counts.all += 1;
  }
  return counts;
};

const priceOf = (product: StylistProduct) => {
  const value = Number(product.price);
  return product.price == null || !Number.isFinite(value) ? null : value;
};

/**
 * คะแนนความเหมาะสม: แท็กโอกาสตรง +3 (ยังไม่ติดแท็ก 0)
 * + คำ "ควรใส่" ของหุ่นในชื่อ/คำอธิบาย/เนื้อผ้า ข้อละ +1 / คำ "ควรเลี่ยง" ข้อละ −4 (หนักกว่าโบนัสโอกาส — ของที่หุ่นควรเลี่ยงจึงอยู่ท้ายเสมอ)
 */
export const fitScore = (
  product: StylistProduct,
  occasion: string,
  guide: StyleGuide | null,
) => {
  let score = isOccasionTagged(product, occasion) ? 3 : 0;
  if (!guide) return score;

  const text = [product.name, product.description, product.fabric]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  for (const word of guide.goodKeywords) if (text.includes(word)) score += 1;
  for (const word of guide.badKeywords) if (text.includes(word)) score -= 4;
  return score;
};

/** ร้านที่ยังมีสินค้าในโอกาสนี้ */
export const shopHasProducts = (
  products: StylistProduct[],
  occasion: string,
  shopId: string,
) => shopId === "all" || filterByOccasion(products, occasion).some((p) => p.brand_id === shopId);

/** occasion → category → shop → sort */
export const applyPicker = (
  products: StylistProduct[],
  state: StylistPickerState,
  guide: StyleGuide | null,
) => {
  const occasionProducts = filterByOccasion(products, state.occasion);

  const inCategory =
    state.category === "all"
      ? occasionProducts
      : occasionProducts.filter((p) => toPickerCategory(p.category) === state.category);

  const inShop =
    state.shopId === "all" ? inCategory : inCategory.filter((p) => p.brand_id === state.shopId);

  // เรียงแบบคงลำดับเดิม (ใหม่ล่าสุดก่อน) เมื่อค่าเท่ากัน
  const indexed = inShop.map((product, index) => ({ product, index }));

  if (state.sort === "fit") {
    const scores = new Map(inShop.map((p) => [p.id, fitScore(p, state.occasion, guide)]));
    indexed.sort((a, b) => scores.get(b.product.id)! - scores.get(a.product.id)! || a.index - b.index);
  } else {
    const direction = state.sort === "price_asc" ? 1 : -1;
    indexed.sort((a, b) => {
      const pa = priceOf(a.product);
      const pb = priceOf(b.product);
      // ไม่มีราคา → ไว้ท้ายเสมอ
      if (pa === null || pb === null) {
        return pa === pb ? a.index - b.index : pa === null ? 1 : -1;
      }
      return (pa - pb) * direction || a.index - b.index;
    });
  }

  return {
    occasionProducts,
    counts: countByCategory(occasionProducts),
    items: indexed.map(({ product }) => product),
  };
};

export const pickerReducer = (
  state: StylistPickerState,
  action: PickerAction,
): StylistPickerState => {
  switch (action.type) {
    case "occasion": {
      // เปลี่ยนโอกาส = category กลับเป็น "ทั้งหมด" / ร้านที่ไม่มีของในโอกาสใหม่ → ทุกร้านค้า
      const keepShop =
        !action.products || shopHasProducts(action.products, action.occasion, state.shopId);
      return {
        ...state,
        occasion: action.occasion,
        category: "all",
        shopId: keepShop ? state.shopId : "all",
      };
    }
    case "mode":
      return { ...state, mode: action.mode };
    case "category":
      // ไม่แตะ shop และ sort
      return { ...state, category: action.category };
    case "shop":
      return { ...state, shopId: action.shopId };
    case "sort":
      return { ...state, sort: action.sort };
    case "productsLoaded":
      return shopHasProducts(action.products, state.occasion, state.shopId)
        ? state
        : { ...state, shopId: "all" };
    default:
      return state;
  }
};
