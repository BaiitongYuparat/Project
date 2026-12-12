import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AppealSummary } from "../service/appealService";

type UiState = {
  isLoginOpen: boolean;
  // popup บัญชีถูกระงับ
  isSuspendedOpen: boolean;
  // มี token = โดนระงับตอน login → ยื่นคำร้องได้ / null = โดนระงับระหว่างใช้งาน → แจ้งเตือนอย่างเดียว
  appealToken: string | null;
  // คำร้องล่าสุด (จาก response ตอน login) — null ถ้ายังไม่เคยยื่น
  latestAppeal: AppealSummary | null;
  // popup รายงานภาพที่ AI สร้างผิดพลาด
  isAiReportOpen: boolean;
  /** เปิดจากปุ่มใต้ผลลัพธ์ = ผูกภาพไว้แล้ว / null = ให้ผู้ใช้เลือกภาพเอง */
  aiReportTryOnId: string | null;
  /** ภาพที่เพิ่งรายงานไปในรอบนี้ — ซ่อนปุ่มรายงานซ้ำ */
  reportedTryOnIds: string[];
};

const initialState: UiState = {
  isLoginOpen: false,
  isSuspendedOpen: false,
  appealToken: null,
  latestAppeal: null,
  isAiReportOpen: false,
  aiReportTryOnId: null,
  reportedTryOnIds: [],
};

export const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    openLogin: (state) => {
      state.isLoginOpen = true;
    },
    closeLogin: (state) => {
      state.isLoginOpen = false;
    },
    openSuspended: (
      state,
      action: PayloadAction<{ appealToken?: string | null; appeal?: AppealSummary | null } | undefined>,
    ) => {
      state.isSuspendedOpen = true;
      state.appealToken = action.payload?.appealToken ?? null;
      state.latestAppeal = action.payload?.appeal ?? null;
    },
    closeSuspended: (state) => {
      state.isSuspendedOpen = false;
      state.appealToken = null;
    },
    setSuspendedAppeal: (state, action: PayloadAction<AppealSummary | null>) => {
      state.latestAppeal = action.payload;
    },
    openAiReport: (state, action: PayloadAction<string | undefined>) => {
      state.isAiReportOpen = true;
      state.aiReportTryOnId = action.payload ?? null;
    },
    closeAiReport: (state) => {
      state.isAiReportOpen = false;
      state.aiReportTryOnId = null;
    },
    markTryOnReported: (state, action: PayloadAction<string>) => {
      if (!state.reportedTryOnIds.includes(action.payload)) {
        state.reportedTryOnIds.push(action.payload);
      }
    },
  },
});

export const {
  openLogin,
  closeLogin,
  openSuspended,
  closeSuspended,
  setSuspendedAppeal,
  openAiReport,
  closeAiReport,
  markTryOnReported,
} = uiSlice.actions;
export default uiSlice.reducer;
