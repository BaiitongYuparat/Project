import api from "./api";
import type { StylistLooksResult } from "../types/stylist";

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
