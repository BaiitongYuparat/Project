import { IonIcon } from "@ionic/react";
import {
  cameraOutline,
  personOutline,
  accessibilityOutline,
  handLeftOutline,
  sunnyOutline,
  expandOutline,
} from "ionicons/icons";

import FormCard from "../../../components/FormCard";

// สรุปจากเงื่อนไขตรวจรูปใน backend/src/services/bodyImageValidationService.ts
const RULES = [
  {
    icon: personOutline,
    text: "ถ่ายรูปตัวคุณเพียงคนเดียว ไม่ใช้ตุ๊กตา รูปวาด หรือรูปคนอื่น",
  },
  {
    icon: accessibilityOutline,
    text: "ยืนตัวตรงตามธรรมชาติ ไม่นั่ง ย่อตัว เอนตัว หรือกระโดด",
  },
  {
    icon: handLeftOutline,
    text: "แขนแนบลำตัวพักลงตามธรรมชาติ ไม่จับเอว ไม่ชูต้อน ไม่โพสท่า",
  },
  {
    icon: sunnyOutline,
    text: "ถ่ายในที่แสงสว่างพอ ภาพไม่มืด ไม่สั่นหรือเบลอ รายละเอียดตัวคุณเห็นชัดแยกจากพื้นหลังได้",
  },
  {
    icon: expandOutline,
    text: "เห็นทั้งตัวตั้งแต่ศีรษะถึงเท้าครบ ไม่โดนขอบภาพตัด",
  },
] as const;

export default function BodyPhotoHints() {
  return (
    <FormCard icon={cameraOutline} title="วิธีถ่ายรูปให้ผ่านการตรวจสอบ" desc="AI จะตรวจรูปทุกมุมก่อนบันทึก">
      <ul className="grid gap-3 rounded-2xl bg-[#FBF7EF] p-4 sm:grid-cols-2 xl:grid-cols-5">
        {RULES.map((rule) => (
          <li key={rule.text} className="flex items-start gap-3">
            <IonIcon icon={rule.icon} className="mt-0.5 shrink-0 text-base text-[#A8854A]" />
            <span className="text-[13px] leading-5 text-[#6B5A4E]">{rule.text}</span>
          </li>
        ))}
      </ul>
    </FormCard>
  );
}
