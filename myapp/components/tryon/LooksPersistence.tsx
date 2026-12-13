import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";

import type { RootState } from "../../store/store";
import { setLooks, type SavedLook } from "../../store/tryOnSlice";

const keyOf = (userId: string) => `tryon.looks.${userId}`;

/** ลบลุคที่บันทึกไว้ในเครื่องของ user (ใช้ตอนลบบัญชี) */
export const clearSavedLooks = (userId: string) =>
  AsyncStorage.removeItem(keyOf(userId)).catch(() => undefined);

/** เก็บลุคที่บันทึกไว้ลงเครื่อง (ต่อบัญชี) — เหมือนเว็บที่เก็บใน localStorage */
export default function LooksPersistence() {
  const dispatch = useDispatch();
  const userId = useSelector((state: RootState) => state.user.user?.id ?? null);
  const looks = useSelector((state: RootState) =>
    userId ? state.tryOn.looksByUser[userId] : undefined,
  );
  // โหลดจากเครื่องเสร็จแล้วสำหรับ user นี้ → หลังจากนี้ค่อยบันทึก
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) {
      loadedFor.current = null;
      return;
    }
    let cancelled = false;
    AsyncStorage.getItem(keyOf(userId))
      .then((raw) => {
        if (cancelled) return;
        const saved: SavedLook[] = raw ? JSON.parse(raw) : [];
        dispatch(setLooks({ userId, looks: saved }));
      })
      .catch((err) => console.log("Load saved looks failed:", err))
      .finally(() => {
        if (!cancelled) loadedFor.current = userId;
      });
    return () => {
      cancelled = true;
    };
  }, [userId, dispatch]);

  useEffect(() => {
    if (!userId || loadedFor.current !== userId) return;
    const write = looks
      ? AsyncStorage.setItem(keyOf(userId), JSON.stringify(looks))
      : AsyncStorage.removeItem(keyOf(userId));
    write.catch((err) => console.log("Save looks failed:", err));
  }, [userId, looks]);

  return null;
}
