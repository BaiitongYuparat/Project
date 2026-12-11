import { useEffect } from "react";
import Button from "./Button";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";

interface ConfirmLogoutModalProps {
  open: boolean;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function ConfirmLogoutModal({
  open,
  loading,
  onCancel,
  onConfirm,
}: ConfirmLogoutModalProps) {
  useBodyScrollLock(open);

  // กด Esc เพื่อปิด (ยกเว้นระหว่างกำลังออกจากระบบ)
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1C1410]/55 p-4 backdrop-blur-sm animate-modal-fade"
      onClick={loading ? undefined : onCancel}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-logout-title"
        aria-describedby="confirm-logout-desc"
        className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-white text-center shadow-[0_24px_64px_-16px_rgba(28,20,16,0.45)] ring-1 ring-[#3B2C25]/[0.08] animate-modal-pop"
        onClick={(event) => event.stopPropagation()}
      >
        {/* แสงทองจาง ๆ ด้านบน */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-admin-100/80 to-transparent"
        />

        <div className="relative px-7 pb-7 pt-9">
          {/* ไอคอนออกจากระบบ */}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-[0_6px_20px_-6px_rgba(194,151,74,0.55)] ring-1 ring-admin-200">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-admin-300 to-admin-600 text-white">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-6 w-6 translate-x-px"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 4.5H17.5A2 2 0 0 1 19.5 6.5V17.5A2 2 0 0 1 17.5 19.5H14" />
                <path d="M10 16 6 12l4-4" />
                <path d="M6 12h9.5" />
              </svg>
            </span>
          </div>

          <h2
            id="confirm-logout-title"
            className="mt-5 text-xl font-semibold tracking-tight text-[#3B2C25]"
          >
            ยืนยันการออกจากระบบ
          </h2>

          <p
            id="confirm-logout-desc"
            className="mx-auto mt-2 max-w-[19rem] text-sm leading-relaxed text-[#928474]"
          >
            คุณแน่ใจหรือไม่ว่าต้องการออกจากระบบ? คุณจะต้องเข้าสู่ระบบอีกครั้งเพื่อกลับมาใช้งาน
          </p>

          <div className="mt-7 flex flex-col-reverse gap-2.5 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={loading}
              className="w-full sm:flex-1"
              autoFocus
            >
              ยกเลิก
            </Button>

            <Button
              type="button"
              variant="primary"
              onClick={onConfirm}
              loading={loading}
              className="w-full sm:flex-1"
            >
              {loading ? "กำลังออกจากระบบ..." : "ออกจากระบบ"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
