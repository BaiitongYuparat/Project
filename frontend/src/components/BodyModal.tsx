// components/BodyModal.tsx
import { useState } from "react";

import BodyForm, { type BodyFormValues } from "./BodyForm";
import { createBody } from "../services/bodyService";
import { setBody } from "../store/bodySlice";
import { closeBody } from "../store/uiSlice";
import { useDispatch } from "react-redux";
import { updateMe,  } from "../services/userService";
import GenderSelector from "./GenderSelector";
import ConsentSection from "./userConsent";
import { NO_CONSENT, type ConsentState } from "./consentItems";
import { setConsent } from "../services/userconsentService";
import type { Gender } from "../types/user";



type BodyModalProps = {
  isOpen: boolean;
};

export default function BodyModal({ isOpen }: BodyModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const dispatch = useDispatch();
  const [gender, setGender] = useState<Gender | "">("");
  const [consent, setConsentState] = useState<ConsentState>(NO_CONSENT);

  if (!isOpen) return null;

  

  const handleCreateBody = async (data: BodyFormValues) => {
    if (!gender) {
      setError("กรุณาเลือกเพศก่อนบันทึก เพื่อใช้ในการวิเคราะห์รูปร่าง");
      return;
    }

    if (!consent.body_data) {
      setError("กรุณายินยอมให้ใช้ข้อมูลสรีระเพื่อวิเคราะห์รูปร่าง จึงจะดำเนินการต่อได้");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      // บันทึกความยินยอมก่อนส่งข้อมูลสรีระเสมอ
      await setConsent([
        { type: "body_data", granted: consent.body_data },
        { type: "photo_analysis", granted: consent.photo_analysis },
      ]);
      // บันทึกเพศ
      await updateMe({ gender });
      const savedBody = await createBody(data);
      // เก็บข้อมูล Body ที่บันทึกสำเร็จลง Redux
      dispatch(setBody(savedBody));
      // ปิด Modal หลังบันทึกสำเร็จเท่านั้น
      dispatch(closeBody());
    } catch (error) {
      console.error("Create body failed:", error);
      setError("บันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="body-modal-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[28px] bg-[#FAF7F4] p-4 sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 rounded-[22px] bg-secondary p-5 text-left text-[#F7F1E6]">
          <h2 id="body-modal-title" className="text-xl font-bold leading-tight">
            ข้อมูลร่างกาย
          </h2>
          <p className="mt-0.5 text-sm text-[#F7F1E6]/70">
            กรุณากรอกข้อมูลร่างกายของคุณ
          </p>
        </div>

        <div className="mb-4">
          <GenderSelector value={gender} onChange={setGender} />
        </div>

        <BodyForm onSubmit={handleCreateBody} isLoading={isLoading}>
          <ConsentSection value={consent} onChange={setConsentState} disabled={isLoading} />
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
        </BodyForm>
      </div>
    </div>
  );
}
