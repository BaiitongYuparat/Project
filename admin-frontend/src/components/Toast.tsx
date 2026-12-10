import { useEffect } from "react";

type ToastTone = "success" | "error";

type ToastProps = {
  /** null = ไม่แสดง */
  message: string | null;
  tone?: ToastTone;
  onClose: () => void;
  /** ระยะเวลาก่อนปิดอัตโนมัติ (ms) — default 3500 */
  duration?: number;
};

const toneClass: Record<ToastTone, string> = {
  success: "bg-emerald-600",
  error: "bg-red-600",
};

export default function Toast({
  message,
  tone = "success",
  onClose,
  duration = 3500,
}: ToastProps) {
  useEffect(() => {
    if (!message) return;

    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  return (
    <div
      role="status"
      className={`fixed bottom-6 right-6 z-[60] max-w-sm rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${toneClass[tone]}`}
    >
      {message}
    </div>
  );
}
