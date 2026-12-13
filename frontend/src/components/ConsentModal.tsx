import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";

import Button from "./Button";
import { CONSENT_ITEMS } from "./consentItems";
import { registerConsentHost } from "../services/consentGate";
import { setConsent, type ConsentType } from "../services/userconsentService";

/** popup ขอความยินยอมก่อนใช้ฟีเจอร์ — เปิดผ่าน requestConsent() / ensureConsent() */
export default function ConsentModal() {
  const [type, setType] = useState<ConsentType | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const answerRef = useRef<((granted: boolean) => void) | null>(null);

  const finish = (granted: boolean) => {
    answerRef.current?.(granted);
    answerRef.current = null;
    setType(null);
  };

  useEffect(() => {
    const unregister = registerConsentHost(
      (next) =>
        new Promise((resolve) => {
          answerRef.current = resolve;
          setError("");
          setType(next);
        }),
    );
    return () => {
      unregister();
      answerRef.current?.(false);
      answerRef.current = null;
    };
  }, []);

  const item = CONSENT_ITEMS.find((i) => i.type === type);
  if (!item) return null;

  const accept = async () => {
    setSaving(true);
    setError("");
    try {
      await setConsent([{ type: item.type, granted: true }]);
      finish(true);
    } catch (err) {
      // session หมดอายุ → interceptor เปิดหน้า login แล้ว
      if (isAxiosError(err) && err.response?.status === 401) finish(false);
      else setError("บันทึกความยินยอมไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-modal-title"
        className="w-full max-w-md rounded-2xl bg-white p-6 text-left shadow-xl"
      >
        <h2 id="consent-modal-title" className="text-xl font-bold text-[#3B2A22]">
          ต้องได้รับความยินยอมก่อน
        </h2>
        <div className="mt-4 rounded-2xl bg-[#F3E4D9] p-4">
          <p className="font-bold text-[#3B2A22]">{item.title}</p>
          <p className="mt-1 text-sm text-[#8A7F78]">{item.desc}</p>
        </div>
        <p className="mt-3 text-xs text-[#8A7F78]">
          ถอนความยินยอมได้ทุกเมื่อที่หน้าโปรไฟล์ › ความเป็นส่วนตัว
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <Button className="flex-1" loading={saving} onClick={accept} autoFocus>
            ยินยอมและทำต่อ
          </Button>
          <Button className="flex-1" variant="outline" disabled={saving} onClick={() => finish(false)}>
            ไม่ยินยอม
          </Button>
        </div>
      </div>
    </div>
  );
}
