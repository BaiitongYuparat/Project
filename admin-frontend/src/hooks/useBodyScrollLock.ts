import { useEffect } from "react";

// ล็อกไม่ให้หน้าด้านหลังเลื่อนขณะเปิด popup/modal (ใช้ซ้ำได้กับ modal อื่น)
// เผื่อความกว้าง scrollbar ไว้ เพื่อไม่ให้หน้าด้านหลังขยับตอนเปิด/ปิด
let lockCount = 0;
let previous: { overflow: string; paddingRight: string } | null = null;

export function useBodyScrollLock(locked = true) {
  useEffect(() => {
    if (!locked) return;

    const root = document.documentElement;

    if (lockCount === 0) {
      const scrollbarWidth = window.innerWidth - root.clientWidth;
      previous = {
        overflow: root.style.overflow,
        paddingRight: root.style.paddingRight,
      };
      root.style.overflow = "hidden";
      if (scrollbarWidth > 0) {
        root.style.paddingRight = `${scrollbarWidth}px`;
      }
    }
    lockCount++;

    return () => {
      lockCount--;
      if (lockCount === 0 && previous) {
        root.style.overflow = previous.overflow;
        root.style.paddingRight = previous.paddingRight;
        previous = null;
      }
    };
  }, [locked]);
}
