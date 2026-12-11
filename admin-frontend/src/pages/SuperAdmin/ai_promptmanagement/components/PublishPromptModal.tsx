import { useEffect, useId, useState } from "react";
import { IonIcon } from "@ionic/react";
import { closeOutline, cloudUploadOutline } from "ionicons/icons";
import Button from "../../../../components/Button";
import Textarea from "../../../../components/Textarea";

type PublishPromptModalProps = {
  open: boolean;
  promptName: string;
  nextVersion: number | null;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (changeNote: string) => void;
};

export default function PublishPromptModal({
  open,
  promptName,
  nextVersion,
  saving,
  error,
  onCancel,
  onConfirm,
}: PublishPromptModalProps) {
  const titleId = useId();
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNote("");
    setNoteError(null);
  }, [open]);

  useEffect(() => {
    if (!open || saving) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, saving, onCancel]);

  if (!open) return null;

  const handleConfirm = () => {
    const trimmed = note.trim();
    if (trimmed.length < 3) {
      setNoteError("กรุณาระบุหมายเหตุการเผยแพร่อย่างน้อย 3 ตัวอักษร");
      return;
    }
    setNoteError(null);
    onConfirm(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1C1410]/55 backdrop-blur-sm p-4"
      onClick={saving ? undefined : onCancel}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-admin-100 text-admin-700">
            <IonIcon icon={cloudUploadOutline} className="text-xl" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            aria-label="ปิดหน้าต่าง"
            className="rounded-lg p-1.5 text-2xl text-sand-500 hover:bg-sand-100 disabled:opacity-40"
          >
            <IonIcon icon={closeOutline} />
          </button>
        </div>

        <h2 id={titleId} className="mt-3 text-lg font-semibold text-sand-900">
          เผยแพร่ prompt
        </h2>
        <p className="mt-1 text-sm text-sand-500">
          <span className="font-medium text-sand-700">{promptName}</span>{" "}
          {nextVersion ? `จะเป็นเวอร์ชัน v${nextVersion}` : ""} — AI
          จะเริ่มใช้ทันทีหลังยืนยัน
        </p>

        <div className="mt-4">
          <Textarea
            label="หมายเหตุการเปลี่ยนแปลง"
            rows={3}
            maxLength={500}
            showCount
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="เช่น ปรับเงื่อนไขแสงและเพิ่มคำอธิบายภาษาไทย"
            error={noteError ?? undefined}
            disabled={saving}
          />
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <Button
            variant="cream-outline"
            onClick={onCancel}
            disabled={saving}
          >
            ยกเลิก
          </Button>
          <Button variant="cream" onClick={handleConfirm} disabled={saving}>
            {saving ? "กำลังเผยแพร่..." : "ยืนยันเผยแพร่"}
          </Button>
        </div>
      </div>
    </div>
  );
}
