// ตัวช่วยของหน้า Try-On — พอร์ตจาก frontend/src/components/tryon/types.ts
import type { Product } from "../service/productService";
import { normalizeCategory, slotOf as productSlotOf, type GarmentSlot } from "./product";
import { TRY_ON_ANGLES, type TryOnAngle } from "../store/tryOnSlice";

export { SLOT_CONFLICTS as CONFLICTS } from "./product";

/** ช่องบนตัวของสินค้า — null = หมวดที่ไม่รองรับในหน้า try-on (ไม่แสดงในตัวเลือก) */
export const slotOf = (category?: string | null): GarmentSlot | null => {
  const value = normalizeCategory(category);
  if (!["top", "bottom", "skirt", "dress", "set", "accessories"].includes(value)) return null;
  return productSlotOf(value);
};

/** productId → colorId ที่ผู้ใช้เลือก (ไม่มี = ใช้สีแรก) */
export type ColorSelection = Record<string, string>;

/** สีที่ใช้ลองใส่ — ที่เลือกไว้ หรือสีแรก; null = สินค้าไม่มีระบบสี */
export const colorOf = (product: Product, selection: ColorSelection): string | null => {
  const colors = product.colors ?? [];
  const chosen = selection[product.id];
  if (chosen && colors.some((c) => c.id === chosen)) return chosen;
  return colors[0]?.id ?? null;
};

/** รูปตัวอย่างของสินค้าตามสี — รูปหน้าของสีนั้น > รูปแรกของสีนั้น > รูปแรกของสินค้า */
export const garmentImage = (product: Product, colorId: string | null): string | null => {
  const images = colorId ? product.colors?.find((c) => c.id === colorId)?.images ?? [] : [];
  const pick = images.find((i) => i.view === "FRONT") ?? images[0];
  return pick?.image_url ?? product.images?.[0]?.image_url ?? null;
};

/** สินค้านี้มีรูปมุมที่เลือกหรือไม่ — รูปที่ไม่ระบุมุมนับเป็นด้านหน้า */
export const hasView = (product: Product, angle: TryOnAngle): boolean => {
  const view = angle.toUpperCase();
  const images = [
    ...(product.images ?? []),
    ...(product.colors ?? []).flatMap((c) => c.images ?? []),
  ];
  return images.some((i) => i.image_url && (i.view ?? "FRONT") === view);
};

export const angleLabelOf = (angle: TryOnAngle | null | undefined) =>
  TRY_ON_ANGLES.find((a) => a.key === angle)?.label ?? "-";

/** key ของชุดที่จะ gen — ใช้เทียบว่าภาพที่แสดงตรงกับตัวเลือกปัจจุบันหรือไม่ */
export const signatureOf = (
  subjectKey: string,
  angle: TryOnAngle,
  items: { product_id: string; color_id: string | null }[],
) => `${subjectKey}|${angle}|${items.map((i) => `${i.product_id}:${i.color_id ?? ""}`).join(",")}`;

/** id สุ่มสำหรับลุคที่บันทึก (ไม่ต้องปลอดภัยระดับ crypto) */
export const randomId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
