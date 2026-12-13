import Button from "../../../../components/Button";
import { useModalDismiss } from "../../../../hooks/useModalDismiss";

interface LikeLimitDialogProps {
  open: boolean;
  loading?: boolean;
  /** ยืนยัน → ลบลุคเก่าสุดอัตโนมัติแล้วถูกใจลุคนี้ */
  onConfirm: () => void;
  /** ไม่ยืนยัน → ไม่เพิ่ม (ผู้ใช้ไปลบลุคเองใน My Outfit) */
  onCancel: () => void;
}

/** ถูกใจครบ 100 ลุคแล้ว — ถามก่อนว่าจะให้ลบลุคเก่าสุดอัตโนมัติไหม */
export default function LikeLimitDialog({ open, loading = false, onConfirm, onCancel }: LikeLimitDialogProps) {
  useModalDismiss(open, onCancel);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="like-limit-title"
        className="w-full max-w-sm rounded-2xl bg-white p-6 text-left shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="like-limit-title" className="text-lg font-semibold text-[#241C16]">
          ลุคที่ถูกใจเต็มแล้ว
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#685246]">
          ถูกใจได้สูงสุด 100 ลุค โดยที่ลุคเก่าจะถูกลบอัตโนมัติ
        </p>
        <p className="mt-1 text-sm leading-relaxed text-[#9A8577]">
          ถ้าไม่ยืนยัน จะเพิ่มลุคนี้ไม่ได้ — ลบลุคที่ไม่ต้องการเองได้ที่ My Outfit แท็บ “ลุค AI Stylist”
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onCancel} disabled={loading}>
            ยกเลิก
          </Button>
          <Button size="sm" onClick={onConfirm} disabled={loading}>
            {loading ? "กำลังบันทึก..." : "ยืนยัน ลบลุคเก่าสุด"}
          </Button>
        </div>
      </div>
    </div>
  );
}
