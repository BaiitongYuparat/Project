import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/**
 * ลุคที่กดถูกใจจาก AI Stylist (Mix & Match) — สำเนาจาก DB (stylist_liked_looks) โหลดตอน login
 * แยกจาก "ลุคที่บันทึกไว้" ของหน้า Visual Try-On (tryonSlice) — คนละที่เก็บ คนละแท็บใน My Outfit
 */
export interface LikedStylistLook {
  id: string;
  name: string;
  /** โอกาสที่เลือกตอนจัดลุค เช่น ทำงาน */
  occasion: string;
  /** เหตุผลที่ AI เลือกลุคนี้ */
  reason: string;
  /** id สินค้าในลุค */
  productIds: string[];
  created_at: string;
}

export interface StylistLikesState {
  /** userId → ลุคที่ถูกใจ (ใหม่สุดก่อน) */
  looksByUser: Record<string, LikedStylistLook[]>;
}

/** ตรงกับเพดานใน backend (stylistLikedLookService MAX_LOOKS) */
export const MAX_LIKED_LOOKS_PER_USER = 100;

export const initialState: StylistLikesState = { looksByUser: {} };

/** ชุดสินค้าเดียวกัน (ไม่สนลำดับ) = ลุคเดียวกัน */
export const likedLookKey = (productIds: string[]) => [...productIds].sort().join("-");

const stylistLikesSlice = createSlice({
  name: "stylistLikes",
  initialState,
  reducers: {
    /** removedIds = ลุคเก่าสุดที่ backend ลบให้ตอนครบเพดาน (ผู้ใช้ยืนยันแล้ว) */
    likeLook: (state, action: PayloadAction<{ userId: string; look: LikedStylistLook; removedIds?: string[] }>) => {
      const { userId, look, removedIds = [] } = action.payload;
      const key = likedLookKey(look.productIds);
      const others = (state.looksByUser[userId] ?? []).filter(
        (l) => likedLookKey(l.productIds) !== key && !removedIds.includes(l.id),
      );
      state.looksByUser[userId] = [look, ...others].slice(0, MAX_LIKED_LOOKS_PER_USER);
    },
    /** ลุคที่ถูกใจทั้งหมดของผู้ใช้จาก DB */
    setLikedLooks: (state, action: PayloadAction<{ userId: string; looks: LikedStylistLook[] }>) => {
      state.looksByUser[action.payload.userId] = action.payload.looks;
    },
    unlikeLook: (state, action: PayloadAction<{ userId: string; lookId: string }>) => {
      const { userId, lookId } = action.payload;
      state.looksByUser[userId] = (state.looksByUser[userId] ?? []).filter((l) => l.id !== lookId);
    },
    /** ลบบัญชี → ล้างลุคที่ถูกใจของผู้ใช้คนนั้น */
    clearStylistLikes: (state, action: PayloadAction<string>) => {
      delete state.looksByUser[action.payload];
    },
  },
});

export const { likeLook, setLikedLooks, unlikeLook, clearStylistLikes } = stylistLikesSlice.actions;
export default stylistLikesSlice.reducer;
