import type { StylistLook, StylistLookItem } from "../../../../types/stylist";
import { likedLookKey } from "../../../../store/stylistLikesSlice";
import { categoryLabel } from "../../../../components/shop/detail/labels";
import { formatBaht } from "../../../../components/tryon/types";

/** ป้ายหมวด — ใช้ categoryLabel กลาง แต่ bottom ในลุครวมทั้งกางเกงและกระโปรง */
export const lookCategoryLabel = (category: string) =>
  category?.toLowerCase() === "bottom" ? "กางเกง/กระโปรง" : categoryLabel(category) || "สินค้า";

/** ราคาแบบ ฿1,290 — ใช้ฟังก์ชันกลางตัวเดียวกับหน้า Try-On */
export const formatPrice = formatBaht;

export const lookTotal = (look: StylistLook) =>
  look.items.reduce((sum, item) => sum + (item.price ?? 0), 0);

/** ชิ้นหลัก (ไม่ใช่ accessories) — ใช้เป็นรูปหน้าการ์ด */
export const mainItemsOf = (look: StylistLook) =>
  look.items.filter((item) => item.category !== "accessories");

/** สรุปชิ้นในลุคแบบสั้น เช่น "เสื้อ · กางเกง/กระโปรง · เครื่องประดับ 1" */
export const summarizeItems = (items: StylistLookItem[]) => {
  const main = items
    .filter((item) => item.category !== "accessories")
    .map((item) => lookCategoryLabel(item.category));
  const accessories = items.length - main.length;
  return [...main, ...(accessories ? [`เครื่องประดับ ${accessories}`] : [])].join(" · ");
};

/** key ของลุค — ชิ้นซ้ำข้ามลุคได้ แต่ทั้งชุดไม่ซ้ำ (backend ตัดลุคซ้ำทั้งชุดแล้ว) */
export const lookKey = (look: StylistLook) => likedLookKey(look.items.map((item) => item.id));
