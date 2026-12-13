import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AppealSummary } from "../types/appeal";

// ร้านที่เลือกในหน้า home — ใช้ร่วมกับหน้า AI Stylist (จำไว้ตลอด session ของแท็บ)
const SELECTED_SHOP_KEY = "selectedShopId";
const loadSelectedShop = () => {
  try {
    return sessionStorage.getItem(SELECTED_SHOP_KEY) || "all";
  } catch {
    return "all";
  }
};

const uiSlice = createSlice({
  name: "ui",
  initialState: {
    isLoginOpen: false,
    isBodyOpen: false,
    isSuspendedOpen: false,
    // Modal รายงานปัญหาการใช้ AI (เปิดจากเมนูโปรไฟล์ใน Navbar)
    isAiReportOpen: false,
    // ภาพ try-on ที่กำลังรายงาน (เปิดจากปุ่ม "รายงานภาพนี้") — null = เปิดจากเมนูโปรไฟล์
    aiReportTryOnId: null as string | null,
    // คำร้องล่าสุดของบัญชีที่ถูกระงับ (จาก response ตอน login) — ใช้แสดงแจ้งเตือนบน SuspendedAppealModal
    latestAppeal: null as AppealSummary | null,
    // ภาพ try-on ที่เพิ่งรายงานใน session นี้ — ซ่อนปุ่มรายงานทันทีโดยไม่ต้องโหลดใหม่
    reportedTryOnIds: [] as string[],
    // "all" = ทุกร้านค้า, อื่นๆ = brand id
    selectedShopId: loadSelectedShop(),
  },
  reducers: {
    openLogin: (state) => {
      state.isLoginOpen = true;
    },
    closeLogin: (state) => {
      state.isLoginOpen = false;
    },
    openBody: (state) => {
      state.isBodyOpen = true;
    },
    closeBody: (state) => {
      state.isBodyOpen = false;
    },
    openSuspended: (state) => {
      state.isSuspendedOpen = true;
    },
    closeSuspended: (state) => {
      state.isSuspendedOpen = false;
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
      if (!state.reportedTryOnIds.includes(action.payload)) state.reportedTryOnIds.push(action.payload);
    },
    setSuspendedAppeal: (state, action) => {
      state.latestAppeal = action.payload;
    },
    clearSuspendedAppeal: (state) => {
      state.latestAppeal = null;
    },
    setSelectedShop: (state, action: { payload: string }) => {
      state.selectedShopId = action.payload || "all";
      try {
        sessionStorage.setItem(SELECTED_SHOP_KEY, state.selectedShopId);
      } catch {
        // sessionStorage ใช้ไม่ได้ (เช่น private mode) — จำแค่ใน memory
      }
    },
  },
});

export const {
  openLogin,
  closeLogin,
  openBody,
  closeBody,
  openSuspended,
  closeSuspended,
  openAiReport,
  closeAiReport,
  markTryOnReported,
  setSuspendedAppeal,
  clearSuspendedAppeal,
  setSelectedShop,
} = uiSlice.actions;

export default uiSlice.reducer;
