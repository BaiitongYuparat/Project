import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { logout } from "./userSlice";

export const TRY_ON_ANGLES = [
  { key: "front", label: "หน้า" },
  { key: "left", label: "ซ้าย" },
  { key: "right", label: "ขวา" },
  { key: "back", label: "หลัง" },
] as const;

export type TryOnAngle = (typeof TRY_ON_ANGLES)[number]["key"];

export type AngleImages = Record<TryOnAngle, string | null>;

/** โหมดผู้ลอง — null = ยังไม่ได้เลือก (แสดงหน้าเลือกเริ่มต้น) */
export type TryOnMode = "model" | "me" | null;

/** คนที่จะลองใส่ — โมเดลจาก Model Management หรือรูปของผู้ใช้เอง */
export interface TryOnSubject {
  /** "model:<id>" หรือ "me" */
  key: string;
  name: string;
  images: AngleImages;
  /** บรรทัดสรุปรูปร่าง เช่น "พิม · 165 ซม. · Hourglass" */
  info: string;
}

/** สินค้าในลุค — color_id null = สินค้าไม่มีระบบสี */
export interface LookItem {
  product_id: string;
  color_id: string | null;
}

/** ลุค/ชุดที่ผู้ใช้บันทึกไว้ (เหมือนฝั่งเว็บ — เก็บในเครื่องต่อบัญชี) */
export interface SavedLook {
  id: string;
  name: string;
  created_at: string;
  mode: Exclude<TryOnMode, null>;
  subjectKey: string;
  subjectName: string;
  angle: TryOnAngle;
  items: LookItem[];
  /** id งาน try-on ของภาพลุคนี้ (ใช้ขอ URL ภาพใหม่ทุกครั้งที่เปิด) */
  resultId: string;
}

export const MAX_LOOKS_PER_USER = 30;

type TryOnState = {
  mode: TryOnMode;
  subject: TryOnSubject | null;
  angle: TryOnAngle;
  garmentIds: string[];
  /** productId → colorId */
  colorSelection: Record<string, string>;
  /** สินค้าที่ส่งมาจากหน้า Home/My Outfit เพื่อเลือกไว้ล่วงหน้า */
  pendingProductId: string | null;
  /** ลุคที่บันทึกไว้ที่ขอให้หน้า Try-On เปิด (จาก My Outfit) */
  pendingLookId: string | null;
  /** userId → ลุคที่บันทึกไว้ (ใหม่สุดก่อน) */
  looksByUser: Record<string, SavedLook[]>;
};

const initialState: TryOnState = {
  mode: null,
  subject: null,
  angle: "front",
  garmentIds: [],
  colorSelection: {},
  pendingProductId: null,
  pendingLookId: null,
  looksByUser: {},
};

const tryOnSlice = createSlice({
  name: "tryOn",
  initialState,
  reducers: {
    setMode: (state, action: PayloadAction<TryOnMode>) => {
      state.mode = action.payload;
    },
    setSubject: (state, action: PayloadAction<TryOnSubject | null>) => {
      state.subject = action.payload;
    },
    setAngle: (state, action: PayloadAction<TryOnAngle>) => {
      state.angle = action.payload;
    },
    // มาจากหน้า Home/Product Detail: เลือกสินค้าชิ้นนั้นไว้ให้เลย
    startWithProduct: (state, action: PayloadAction<string>) => {
      state.pendingProductId = action.payload;
      state.garmentIds = [action.payload];
    },
    // มาจาก AI Stylist: เลือกทั้งลุคไว้ให้
    startWithProducts: (state, action: PayloadAction<string[]>) => {
      state.pendingProductId = action.payload[0] ?? null;
      state.garmentIds = action.payload;
      state.colorSelection = {};
    },
    // มาจาก My Outfit: เปิดลุคที่บันทึกไว้
    startWithLook: (state, action: PayloadAction<string>) => {
      state.pendingLookId = action.payload;
    },
    consumePending: (state) => {
      state.pendingProductId = null;
      state.pendingLookId = null;
    },
    addGarment: (state, action: PayloadAction<string>) => {
      if (!state.garmentIds.includes(action.payload)) {
        state.garmentIds.push(action.payload);
      }
    },
    removeGarment: (state, action: PayloadAction<string>) => {
      state.garmentIds = state.garmentIds.filter((id) => id !== action.payload);
    },
    setGarments: (state, action: PayloadAction<string[]>) => {
      state.garmentIds = action.payload;
    },
    clearGarments: (state) => {
      state.garmentIds = [];
      state.pendingProductId = null;
    },
    setColor: (state, action: PayloadAction<{ productId: string; colorId: string }>) => {
      state.colorSelection[action.payload.productId] = action.payload.colorId;
    },
    setColorSelection: (state, action: PayloadAction<Record<string, string>>) => {
      state.colorSelection = action.payload;
    },
    setLooks: (state, action: PayloadAction<{ userId: string; looks: SavedLook[] }>) => {
      state.looksByUser[action.payload.userId] = action.payload.looks;
    },
    addLook: (state, action: PayloadAction<{ userId: string; look: SavedLook }>) => {
      const { userId, look } = action.payload;
      state.looksByUser[userId] = [look, ...(state.looksByUser[userId] ?? [])].slice(
        0,
        MAX_LOOKS_PER_USER,
      );
    },
    removeLook: (state, action: PayloadAction<{ userId: string; lookId: string }>) => {
      const { userId, lookId } = action.payload;
      state.looksByUser[userId] = (state.looksByUser[userId] ?? []).filter((l) => l.id !== lookId);
    },
    /** ล้างข้อมูล try-on ของ user (ใช้ตอนลบบัญชี) */
    clearUserData: (state, action: PayloadAction<string>) => {
      delete state.looksByUser[action.payload];
    },
  },
  extraReducers: (builder) => {
    // ออกจากระบบ → ล้างผู้ลอง/สินค้าที่เลือกไว้ (ลุคที่บันทึกเก็บแยกต่อบัญชีอยู่แล้ว)
    builder.addCase(logout, (state) => ({ ...initialState, looksByUser: state.looksByUser }));
  },
});

export const {
  setMode,
  setSubject,
  setAngle,
  startWithProduct,
  startWithProducts,
  startWithLook,
  consumePending,
  addGarment,
  removeGarment,
  setGarments,
  clearGarments,
  setColor,
  setColorSelection,
  setLooks,
  addLook,
  removeLook,
  clearUserData,
} = tryOnSlice.actions;
export default tryOnSlice.reducer;
