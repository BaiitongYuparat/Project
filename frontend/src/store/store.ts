import { configureStore } from '@reduxjs/toolkit'
import bodyReducer from "./bodySlice";
import userReducer from "./userSlice";
import uiReducer from './uiSlice'
import bodyTypeReducer from './bodyTypeSlice';
import tryonReducer, { initialState as initialTryOn, type TryOnState } from './tryonSlice';
import stylistLikesReducer from './stylistLikesSlice';
import { stashLegacyLooks, TRYON_STORAGE_KEY } from './legacyLooks';

// ลุคที่บันทึกไว้ (Try-On + AI Stylist) เก็บใน DB แล้ว — โหลดตอน login (useSavedLooksSync)
// ลุคเดิมที่ค้างในเบราว์เซอร์ → พักไว้แล้วอัปโหลดเข้าบัญชีตอน login
stashLegacyLooks();

// เก็บ session ของหน้า Try-On ลง localStorage เพื่อคงสถานะหลัง refresh
const loadTryOn = (): TryOnState => {
  try {
    const parsed = JSON.parse(localStorage.getItem(TRYON_STORAGE_KEY) ?? 'null');
    if (parsed && typeof parsed === 'object') {
      return { session: parsed.session ?? null, looksByUser: {} };
    }
  } catch {
    // อ่านไม่ได้/ข้อมูลเสีย → เริ่มใหม่
  }
  return initialTryOn;
};

// store ฝั่งลูกค้า — session ผู้ดูแลอยู่ใน admin-frontend/ (adminSlice)
export const store = configureStore({
  reducer: {
    user:userReducer,
    body: bodyReducer,
    ui:uiReducer,
    bodyType: bodyTypeReducer,
    tryon: tryonReducer,
    stylistLikes: stylistLikesReducer,
  },
  preloadedState: { tryon: loadTryOn() },
})

let lastSession = store.getState().tryon.session;
store.subscribe(() => {
  const { session } = store.getState().tryon;
  if (session === lastSession) return;
  lastSession = session;
  try {
    localStorage.setItem(TRYON_STORAGE_KEY, JSON.stringify({ session, looksByUser: {} }));
  } catch {
    // โควต้าเต็ม/โหมดส่วนตัว → ข้าม
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
