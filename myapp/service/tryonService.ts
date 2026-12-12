import { isAxiosError } from "axios";

import api from "./api";
import type { TryOnAngle } from "../store/tryOnSlice";

// พอร์ตจาก frontend/src/services/tryonService.ts

export type TryOnStatus = "PENDING" | "SUCCESS" | "FAILED";

export interface TryOnJob {
  id: string;
  status: TryOnStatus;
  error_code: string | null;
  view: TryOnAngle | null;
  image_url: string | null;
  created_at: string;
  /** เคยถูกรายงานแล้ว — รายงานซ้ำไม่ได้ */
  reported?: boolean;
  /** รายงานขอคืนโควตาได้ (ภาพวันนี้ ไม่ใช่ cache ยังไม่เคยรายงาน) */
  reportable?: boolean;
}

export type TryOnSourceInput = { type: "body" } | { type: "model"; model_id: string };

export interface StartTryOnInput {
  view: TryOnAngle;
  source: TryOnSourceInput;
  items: { product_id: string; color_id?: string }[];
  /** true = ข้าม cache สร้างภาพใหม่ */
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

/** ข้อความ error ที่ backend ส่งมา (4xx เป็นภาษาไทยอยู่แล้ว) */
export function tryOnErrorMessage(err: unknown): string {
  if (err instanceof TryOnWaitError && err.reason === "timeout") {
    return "ใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง";
  }
  if (isAxiosError(err)) {
    const message = (err.response?.data as { message?: string } | undefined)?.message;
    if (message) return message;
  }
  return "สร้างภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
}

/** แปลง error_code ของงานที่ FAILED เป็นข้อความที่ผู้ใช้เข้าใจ */
export function failedJobMessage(code: string | null): string {
  if (code === "FAL_INVALID_INPUT" || code === "BFL_MODERATED") {
    return "ระบบตรวจสอบรูปไม่ผ่าน ลองเปลี่ยนโมเดลหรือสินค้าแล้วลองใหม่";
  }
  if (code?.endsWith("TIMEOUT")) return "ใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง";
  return "สร้างภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
}

/** React Native ไม่มี DOMException — ใช้ error ของเราเองแทน */
export class TryOnWaitError extends Error {
  constructor(public reason: "aborted" | "timeout") {
    super(reason);
    this.name = "TryOnWaitError";
  }
}

const POLL_INTERVAL_MS = 2000;
// ต้องมากกว่า timeout รวมของ provider ทั้งสายใน backend (60+60+90 = 210s)
const POLL_TIMEOUT_MS = 4 * 60 * 1000;

/** poll จนงานเสร็จ — abort signal เพื่อยกเลิก (เช่น ออกจากหน้า) */
export async function waitForTryOn(id: string, signal: AbortSignal): Promise<TryOnJob> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (!signal.aborted && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    if (signal.aborted) break;
    const job = await getTryOn(id);
    if (job.status !== "PENDING") return job;
  }
  throw new TryOnWaitError(signal.aborted ? "aborted" : "timeout");
}
