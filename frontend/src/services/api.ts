import axios from "axios";

import { requestConsent } from "./consentGate";
import { store } from "../store/store";
import { logout } from "../store/userSlice";
import { openLogin } from "../store/uiSlice";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

// Session หมดอายุ/ไม่ถูกต้องกลางทาง → เอา user ออกแล้วเด้ง LoginModal ให้ login ใหม่
// ข้าม endpoint ของ auth เอง — 401 จาก /auth/me, /auth/google เป็น flow ปกติที่ handler จัดการอยู่แล้ว
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status: number | undefined = error?.response?.status;
    const url: string = error?.config?.url ?? "";

    if (
      status === 401 &&
      !url.startsWith("/auth/") &&
      store.getState().user.user !== null
    ) {
      store.dispatch(logout());
      store.dispatch(openLogin());
    }

    // ยังไม่ได้ยินยอมให้ใช้ข้อมูล → เปิด popup ให้ยินยอมก่อน แล้วทำคำขอเดิมต่อให้เลย
    const data = error?.response?.data;
    if (status === 403 && data?.code === "CONSENT_REQUIRED" && error.config) {
      if (await requestConsent(data.consent_type)) return api.request(error.config);
    }

    return Promise.reject(error);
  },
);

/** ข้อความ error ที่ backend ส่งมา (field message) — ไม่มีก็ใช้ข้อความสำรอง */
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const message = (err.response?.data as { message?: unknown } | undefined)?.message;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
};

/** ขอบ่อยเกินโควตา (429) → ต้องรออีกกี่วินาที (จาก retry_after หรือ header Retry-After) — ไม่ใช่ 429 ได้ null */
export const apiRetryAfter = (err: unknown): number | null => {
  if (!axios.isAxiosError(err) || err.response?.status !== 429) return null;
  const fromBody = (err.response.data as { retry_after?: unknown } | undefined)?.retry_after;
  const seconds = Number(fromBody ?? err.response.headers?.["retry-after"]);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
};

export default api;
