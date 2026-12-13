import api from "./api";
import type { StylistLooksResult } from "../types/stylist";
import type { Product } from "./productService";
import { getShops, type Shop } from "./shopService";

/**
 * ลุค (ไม่จำกัดจำนวน — ตามสินค้าที่จับคู่ได้) ที่ AI จับคู่จากสินค้าในร้านค้า ตามโอกาส + รูปร่าง
 * - brandId = null → ทุกร้าน, มีค่า → เฉพาะร้านนั้น
 * - refresh = ข้าม cache ให้ AI จัดใหม่
 */
export async function getStylistLooks(
  occasion: string,
  options: { brandId?: string | null; refresh?: boolean } = {},
): Promise<StylistLooksResult> {
  const response = await api.post<{ data: StylistLooksResult }>("/stylist/looks", {
    occasion,
    refresh: options.refresh ?? false,
    brand_id: options.brandId ?? null,
  });
  return response.data.data;
}

/** สินค้า 1 ชิ้นสำหรับโหมด "เลือกทีละชิ้น" — ข้อมูลเดียวกับการ์ดหน้า home + แท็กโอกาส */
export type StylistProduct = Product & {
  fabric?: string | null;
  /** แท็กโอกาสที่ร้านค้าตั้งไว้ (ค่าจาก DB เช่น Work, Casual) */
  occasions: string[];
  /** โอกาสในหน้า AI Stylist ที่แท็กตรง (เช่น ["ทำงาน"]) — ว่าง = ร้านยังไม่ติดแท็ก */
  occasion_keys: string[];
};

/** สินค้าจริงทุกชิ้นที่ลูกค้าเห็นได้ (กรองตามเพศผู้ใช้แล้ว) — จุดเดียวที่โหมด "เลือกทีละชิ้น" ดึงสินค้า */
export async function fetchStylistProducts(): Promise<StylistProduct[]> {
  const response = await api.get<{ products: StylistProduct[] }>("/stylist/products");
  return response.data.products;
}

/** ร้านค้าที่อนุมัติแล้วและมีสินค้า — dropdown ร้านค้าในหน้า AI Stylist ใช้ผลจากฟังก์ชันนี้เท่านั้น */
export const fetchShops = (): Promise<Shop[]> => getShops();
