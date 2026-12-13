import axios from "axios";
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

/** ลักษณะที่ AI อ่านได้จากรูปที่ค้นหา */
export type ImageSearchAttributes = { category: string; colors: string[]; keywords: string[] };

/** ผลค้นหาด้วยรูป — id สินค้าในร้านเรียงจากเหมือนรูปที่สุด (ว่าง = ไม่พบ)
 * reason: NOT_CLOTHING = รูปไม่มีเสื้อผ้า, NO_MATCH = ร้านไม่มีของที่คล้าย, null = พบสินค้า */
export type ImageSearchResult = {
  product_ids: string[];
  attributes: ImageSearchAttributes | null;
  reason: "NOT_CLOTHING" | "NO_MATCH" | null;
};

/** ค้นหาสินค้าในร้านที่ใกล้เคียงรูป (ต้อง login) — brandId = เฉพาะร้านนั้น */
export async function searchByImage(file: File, options: { brandId?: string | null } = {}): Promise<ImageSearchResult> {
  const form = new FormData();
  form.append("image", file);
  if (options.brandId) form.append("brand_id", options.brandId);
  const response = await api.post<{ data: ImageSearchResult }>("/stylist/image-search", form, { timeout: 60_000 });
  return response.data.data;
}

/** ร้านค้าที่อนุมัติแล้วและมีสินค้า — dropdown ร้านค้าในหน้า AI Stylist ใช้ผลจากฟังก์ชันนี้เท่านั้น */
export const fetchShops = (): Promise<Shop[]> => getShops();

// ---------- ลุคที่กดถูกใจจาก AI Stylist — เก็บใน DB (stylist_liked_looks) ----------
/** สินค้า 1 ชิ้นในลุค — รูปแบบเดียวกับ items ของลุค Try-On */
export type LikedLookItemDto = { product_id: string; color_id: string | null };

export type LikedLookDto = {
  id: string;
  name: string;
  occasion: string;
  reason: string;
  items: LikedLookItemDto[];
  created_at: string;
};

export async function listLikedLooks(): Promise<LikedLookDto[]> {
  const response = await api.get<{ data: LikedLookDto[] }>("/stylist/liked-looks");
  return response.data.data;
}

/** ถูกใจลุค — ชุดสินค้าเดิมซ้ำจะได้แถวเดิมกลับมา */
export async function likeStylistLook(
  input: { name: string; occasion: string; reason: string; items: LikedLookItemDto[] },
  options: { replaceOldest?: boolean } = {},
): Promise<{ look: LikedLookDto; removedIds: string[] }> {
  const response = await api.post<{ data: LikedLookDto; removed_ids?: string[] }>("/stylist/liked-looks", {
    ...input,
    ...(options.replaceOldest ? { replace_oldest: true } : {}),
  });
  return { look: response.data.data, removedIds: response.data.removed_ids ?? [] };
}

/** ถูกใจครบ 100 ลุคแล้ว (409 LIKED_LOOKS_FULL) — ต้องให้ผู้ใช้ยืนยันลบลุคเก่าสุดก่อน */
export const isLikedLooksFull = (err: unknown) =>
  axios.isAxiosError(err) &&
  err.response?.status === 409 &&
  (err.response.data as { code?: unknown } | undefined)?.code === "LIKED_LOOKS_FULL";

export async function unlikeStylistLook(id: string): Promise<void> {
  await api.delete(`/stylist/liked-looks/${id}`);
}
