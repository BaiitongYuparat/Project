
import api, { apiErrorMessage } from "./api";
import type { Angle } from "../components/tryon/types";

export type TryOnStatus = "PENDING" | "SUCCESS" | "FAILED";

export interface TryOnJob {
  id: string;
  status: TryOnStatus;
  error_code: string | null;
  view: Angle | null;
  image_url: string | null;
  created_at: string;
  /** เคยถูกรายงานแล้ว — รายงานซ้ำไม่ได้ */
  reported?: boolean;
  /** รายงานขอคืนโควตาได้ (ภาพวันนี้ ไม่ใช่ cache ยังไม่เคยรายงาน) */
  reportable?: boolean;
}

export type TryOnSourceInput = { type: "body" } | { type: "model"; model_id: string };

export interface StartTryOnInput {
  view: Angle;
  source: TryOnSourceInput;
  items: { product_id: string; color_id?: string }[];
  /** true = ข้าม cache สร้างภาพใหม่ (ไม่ส่ง = ถ้าเคยสร้างชุดเดิมแล้วจะได้ผลเดิมทันที) */
  regenerate?: boolean;
}

/** สร้างงาน generate (backend ตอบ 202 แล้วทำงานเบื้องหลัง) */
export async function startTryOn(input: StartTryOnInput): Promise<{ id: string; status: TryOnStatus }> {
  const response = await api.post<{ id: string; status: TryOnStatus }>("/tryon", input);
  return response.data;
}

export interface TryOnQuota {
  unlimited: boolean;
  /** null = ไม่จำกัด */
  limit: number | null;
  used: number;
  remaining: number | null;
  /** เวลารีเซ็ตโควตา (ISO) — เที่ยงคืนเวลาไทย */
  resets_at: string;
}

/** โควตา gen รูปของวันนี้ */
export async function getTryOnQuota(): Promise<TryOnQuota> {
  const response = await api.get<TryOnQuota>("/tryon/quota");
  return response.data;
}

export interface ReportableTryOn {
  id: string;
  image_url: string;
  created_at: string;
}

/** ภาพของวันนี้ที่รายงานเพื่อขอคืนโควตาได้ */
export async function listReportableTryOns(): Promise<ReportableTryOn[]> {
  const response = await api.get<ReportableTryOn[]>("/tryon/reportable");
  return response.data;
}

/** ประวัติการลองที่สำเร็จ (ล่าสุด 20 รายการ) */
export async function listTryOns(): Promise<TryOnJob[]> {
  const response = await api.get<TryOnJob[]>("/tryon");
  return response.data;
}

export async function getTryOn(id: string): Promise<TryOnJob> {
  const response = await api.get<TryOnJob>(`/tryon/${id}`);
  return response.data;
}

/** ดึงไฟล์ภาพผลลัพธ์ผ่าน backend (ไม่ติด CORS ของ S3) */
export async function downloadTryOnImage(id: string): Promise<Blob> {
  const response = await api.get<Blob>(`/tryon/${id}/download`, { responseType: "blob" });
  return response.data;
}

/** ข้อความ error ที่ backend ส่งมา (4xx เป็นภาษาไทยอยู่แล้ว) */
export function tryOnErrorMessage(err: unknown): string {
  return apiErrorMessage(err, "สร้างภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
}

/** แปลง error_code ของงานที่ FAILED เป็นข้อความที่ผู้ใช้เข้าใจ */
export function failedJobMessage(code: string | null): string {
  if (code === "FAL_INVALID_INPUT" || code === "BFL_MODERATED") {
    return "ระบบตรวจสอบรูปไม่ผ่าน ลองเปลี่ยนโมเดลหรือสินค้าแล้วลองใหม่";
  }
  if (code?.endsWith("TIMEOUT")) return "ใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง";
  return "สร้างภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
}

const POLL_INTERVAL_MS = 2000;
// ต้องมากกว่า timeout รวมของ provider ทั้งสายใน backend (60+60+90 = 210s)
const POLL_TIMEOUT_MS = 4 * 60 * 1000;

/** poll จนงานเสร็จ — เรียก signal.aborted เพื่อยกเลิก (เช่น ออกจากหน้า) */
export async function waitForTryOn(id: string, signal: AbortSignal): Promise<TryOnJob> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (!signal.aborted && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    if (signal.aborted) break;
    const job = await getTryOn(id);
    if (job.status !== "PENDING") return job;
  }
  throw new DOMException(signal.aborted ? "aborted" : "timeout", signal.aborted ? "AbortError" : "TimeoutError");
}

// ---------- ลุคที่บันทึกไว้ (ปุ่ม "บันทึกเป็นลุค/ชุด") — เก็บใน DB (try_on_logs) ----------
export interface SavedTryOnLookDto {
  id: string;
  name: string;
  saved_at: string;
  view: Angle | null;
  items: { product_id: string; color_id: string | null }[];
  model_id: string | null;
  model_name: string | null;
}

export async function listSavedTryOnLooks(): Promise<SavedTryOnLookDto[]> {
  const response = await api.get<SavedTryOnLookDto[]>("/tryon/looks");
  return response.data;
}

/** บันทึกภาพลองสวม (id งาน try-on) เป็นลุค — บันทึกซ้ำ = เปลี่ยนชื่อ */
export async function saveTryOnLook(tryOnId: string, name: string): Promise<void> {
  await api.put(`/tryon/${tryOnId}/look`, { name });
}

/** เลิกบันทึกลุค — ภาพยังอยู่ในประวัติการลอง */
export async function unsaveTryOnLook(tryOnId: string): Promise<void> {
  await api.delete(`/tryon/${tryOnId}/look`);
}
