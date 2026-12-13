import { useEffect } from "react";

/**
 * พฤติกรรมกลางของกล่องซ้อนกลางจอ: กด Escape = ปิด และล็อกการเลื่อนหน้าข้างหลังขณะเปิด
 * (คืนค่า overflow เดิมตอนปิด/unmount)
 */
export function useModalDismiss(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);
}
