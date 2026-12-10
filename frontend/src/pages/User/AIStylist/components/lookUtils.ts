import type { StylistLook, StylistLookItem } from "../../../../types/stylist";

export const CATEGORY_LABEL: Record<string, string> = {
  top: "เสื้อ",
  bottom: "กางเกง/กระโปรง",
  dress: "เดรส",
  set: "ชุดเซ็ต",
  accessories: "เครื่องประดับ",
};

export const formatPrice = (price: number) => `฿${price.toLocaleString("th-TH")}`;

export const lookTotal = (look: StylistLook) =>
  look.items.reduce((sum, item) => sum + (item.price ?? 0), 0);

/** ชิ้นหลัก (ไม่ใช่ accessories) — ใช้เป็นรูปหน้าการ์ด */
export const mainItemsOf = (look: StylistLook) =>
  look.items.filter((item) => item.category !== "accessories");

/** สรุปชิ้นในลุคแบบสั้น เช่น "เสื้อ · กางเกง/กระโปรง · เครื่องประดับ 1" */
export const summarizeItems = (items: StylistLookItem[]) => {
  const main = items
    .filter((item) => item.category !== "accessories")
    .map((item) => CATEGORY_LABEL[item.category] ?? item.category);
  const accessories = items.length - main.length;
  return [...main, ...(accessories ? [`เครื่องประดับ ${accessories}`] : [])].join(" · ");
};

/** key ของลุค — ชิ้นซ้ำข้ามลุคได้ แต่ทั้งชุดไม่ซ้ำ (backend ตัดลุคซ้ำทั้งชุดแล้ว) */
export const lookKey = (look: StylistLook) =>
  look.items
    .map((item) => item.id)
    .sort()
    .join("-");
