import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useDispatch, useSelector } from "react-redux";
import { IonIcon } from "@ionic/react";
import {
  alertCircleOutline,
  checkmarkCircleOutline,
  closeOutline,
} from "ionicons/icons";

import Button from "./Button";
import type { RootState } from "../store/store";
import { closeAiReport, markTryOnReported } from "../store/uiSlice";
import { submitAiReport } from "../services/aiReportService";
import { getTryOn, listReportableTryOns, type ReportableTryOn } from "../services/tryonService";

// Modal แจ้งภาพที่ AI สร้างผิดพลาด — เปิดจากเมนูโปรไฟล์ (Navbar)
// shopper เลือกภาพที่ผิดพลาด + อธิบายปัญหา → แอดมินตรวจสอบ → อนุมัติแล้วคืนโควตา gen รูป 1 รูป

const inputClass =
  "w-full rounded-xl border border-secondary/20 bg-white px-3 py-2.5 text-sm text-secondary placeholder:text-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary";

const getErrorResponse = (
  err: unknown
): { status?: number; data?: { error?: string; message?: string } } => {
  if (err && typeof err === "object" && "response" in err) {
    return (
      (err as {
        response?: {
          status?: number;
          data?: { error?: string; message?: string };
        };
      }).response ?? {}
    );
  }
  return {};
};

function AIReportDialog() {
  const dispatch = useDispatch();
  const presetTryOnId = useSelector((state: RootState) => state.ui.aiReportTryOnId);

  // ภาพที่รายงาน: เปิดจากปุ่มใต้ผลลัพธ์ = ผูกไว้แล้ว (อ่านอย่างเดียว) / เปิดจาก Navbar = ให้ผู้ใช้เลือก
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [options, setOptions] = useState<ReportableTryOn[]>([]);
  const [presetImage, setPresetImage] = useState<string | null>(null);
  const [imagesLoading, setImagesLoading] = useState(true);
  const [imagesError, setImagesError] = useState(false);
  const tryOnId = presetTryOnId ?? pickedId;

  useEffect(() => {
    let cancelled = false;
    const request = presetTryOnId
      ? getTryOn(presetTryOnId).then((job) => setPresetImage(job.image_url))
      : listReportableTryOns().then(setOptions);
    request
      .catch((err) => {
        console.error("Failed to load report images:", err);
        if (!cancelled) setImagesError(true);
      })
      .finally(() => {
        if (!cancelled) setImagesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [presetTryOnId]);

  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (submitting) return;
    dispatch(closeAiReport());
  };

  // ปิดด้วย Esc (unmount ทั้ง dialog → ฟอร์มถูกล้างอัตโนมัติ)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) dispatch(closeAiReport());
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [submitting, dispatch]);

  const messageLength = message.trim().length;
  const canSubmit =
    !submitting && !!tryOnId && messageLength >= 10 && messageLength <= 2000;

  const handleSubmit = async () => {
    if (!tryOnId) {
      setError("กรุณาเลือกภาพที่ต้องการรายงาน");
      return;
    }
    if (!canSubmit) {
      setError("กรุณาอธิบายปัญหาอย่างน้อย 10 ตัวอักษร");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await submitAiReport({
        message: message.trim(),
        page_url: window.location.pathname,
        try_on_log_id: tryOnId,
      });
      if (tryOnId) dispatch(markTryOnReported(tryOnId));
      setSubmitted(true);
    } catch (err: unknown) {
      const resp = getErrorResponse(err);
      setError(
        resp.data?.error ??
          resp.data?.message ??
          "ส่งรายงานไม่สำเร็จ กรุณาลองใหม่"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-report-title"
      onClick={close}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 py-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
      >
        {/* Header */}
       <div className="relative border-b border-secondary/10 px-6 pb-4 pt-6">
  <button
    type="button"
    onClick={close}
    disabled={submitting}
    aria-label="ปิดหน้าต่าง"
    className="absolute right-4 top-4 rounded-lg p-1.5 text-2xl text-secondary/60 transition-colors hover:bg-secondary/10 hover:text-secondary disabled:opacity-40"
  >
    <IonIcon icon={closeOutline} />
  </button>

  <div className="flex flex-col items-center text-center">
    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-2xl text-secondary">
      <IonIcon icon={alertCircleOutline} />
    </span>
    <h2
      id="ai-report-title"
      className="mt-3 text-lg font-semibold text-secondary"
    >
      แจ้งภาพที่ AI สร้างผิดพลาด
    </h2>
    <p className="mt-1 text-sm text-secondary/60">
      แอดมินจะตรวจสอบ หากอนุมัติจะคืน 1 เครดิตให้คุณ
    </p>
  </div>
</div>

        {/* Body */}
        {submitted ? (
          <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-600">
              <IonIcon icon={checkmarkCircleOutline} />
            </span>
            <div>
              <p className="font-semibold text-secondary">ส่งเรื่องเรียบร้อยแล้ว</p>
              <p className="mt-1 text-sm text-secondary/60">
                รอแอดมินตรวจสอบ — หากอนุมัติคุณจะได้รับเครดิตคืน 1 เครดิต
              </p>
            </div>
            <Button variant="secondary" onClick={close} className="w-full">
              ปิดหน้าต่าง
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {/* ภาพที่ต้องการรายงาน */}
              <div>
                <p className="mb-1 text-sm font-medium text-secondary">
                  ภาพที่ต้องการรายงาน <span className="text-red-500">*</span>
                </p>
                {imagesLoading ? (
                  <p className="text-sm text-secondary/50">กำลังโหลดภาพ...</p>
                ) : imagesError ? (
                  <p className="text-sm text-red-600">โหลดภาพไม่สำเร็จ กรุณาปิดแล้วลองใหม่</p>
                ) : presetTryOnId ? (
                  presetImage ? (
                    <img
                      src={presetImage}
                      alt="ภาพที่รายงาน"
                      className="h-32 w-24 rounded-lg border border-secondary/20 object-cover"
                    />
                  ) : (
                    <p className="text-sm text-secondary/60">ไม่พบภาพที่รายงาน</p>
                  )
                ) : options.length === 0 ? (
                  <p className="rounded-xl bg-secondary/5 px-3 py-3 text-sm text-secondary/70">
                    ยังไม่มีภาพที่รายงานได้ในวันนี้ — รายงานได้เฉพาะภาพที่สร้างวันนี้
                    และยังไม่ได้รับโควตาคืน
                  </p>
                ) : (
                  <>
                    <p className="mb-2 text-xs text-secondary/50">
                      เลือกภาพที่ AI สร้างผิดพลาด 1 ภาพ (เฉพาะภาพที่สร้างวันนี้)
                    </p>
                    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="เลือกภาพที่ต้องการรายงาน">
                      {options.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          role="radio"
                          aria-checked={pickedId === o.id}
                          onClick={() => setPickedId(o.id)}
                          className={`overflow-hidden rounded-lg border-2 transition-colors ${
                            pickedId === o.id
                              ? "border-secondary"
                              : "border-transparent hover:border-secondary/30"
                          }`}
                        >
                          <img src={o.image_url} alt="ภาพผลลัพธ์" className="aspect-[3/4] w-full object-cover" />
                        </button>
                      ))}
                    </div>
                    {!pickedId && (
                      <p className="mt-2 text-xs text-red-600">กรุณาเลือกภาพที่ต้องการรายงาน</p>
                    )}
                  </>
                )}
              </div>

              {/* รายละเอียด */}
              <div>
                <label
                  htmlFor="ai-report-input-message"
                  className="mb-1 block text-sm font-medium text-secondary"
                >
                  รายละเอียด <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="ai-report-input-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={2000}
                  rows={5}
                  placeholder="อธิบายภาพที่ AI สร้างผิดพลาด เช่น สีเสื้อเพี้ยน, แขนขาด, ลายผ้าไม่ตรงกับสินค้า"
                  className={`${inputClass} resize-none`}
                />
                <p className="mt-1 text-right text-xs text-secondary/40">
                  {messageLength}/2000
                </p>
              </div>

              {error && (
                <p className="text-sm text-red-600" role="alert">
                  {error}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="flex gap-2 border-t border-secondary/10 px-6 py-4">
              <Button
                variant="outline"
                className="flex-1"
                disabled={submitting}
                onClick={close}
              >
                ยกเลิก
              </Button>
              <Button
                variant="secondary"
                className="flex-1"
                disabled={!canSubmit}
                onClick={handleSubmit}
              >
                {submitting ? "กำลังส่ง..." : "ส่งเรื่อง"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// mount dialog เฉพาะตอนเปิด → state ฟอร์มถูกล้างทุกครั้งที่ปิด
export default function AIReportModal() {
  const open = useSelector((state: RootState) => state.ui.isAiReportOpen);
  if (!open) return null;
  // render ที่ document.body — ไม่ให้ติด stacking context ของ Navbar (z-50) จนไปอยู่หลัง modal อื่น เช่น ประวัติการลอง
  return createPortal(<AIReportDialog />, document.body);
}
