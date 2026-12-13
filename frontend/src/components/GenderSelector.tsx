import { IonIcon } from "@ionic/react";
import { femaleOutline, maleOutline, personOutline } from "ionicons/icons";

import FormCard from "./FormCard";
import type { Gender } from "../types/user";

const OPTIONS: { label: string; value: Gender; icon: string }[] = [
  { label: "ผู้หญิง", value: "FEMALE", icon: femaleOutline },
  { label: "ผู้ชาย", value: "MALE", icon: maleOutline },
];

type Props = {
  value: Gender | "";
  onChange: (value: Gender) => void;
};

export default function GenderSelector({ value, onChange }: Props) {
  return (
    <FormCard icon={personOutline} title="เพศ" desc="ใช้เลือกวิธีวิเคราะห์รูปร่างให้ตรงกับคุณ">
      <div className="flex gap-3">
        {OPTIONS.map((opt) => {
          const selected = value === opt.value;
          return (
            <label
              key={opt.value}
              className={`flex h-[52px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border text-base font-semibold transition focus-within:ring-2 focus-within:ring-[#C9A66B]/50 ${
                selected
                  ? "border-secondary bg-secondary text-[#F7F1E6]"
                  : "border-[#C9A66B]/30 bg-[#FBF7EF] text-secondary hover:bg-[#F5EDDD]"
              }`}
            >
              <input
                type="radio"
                name="gender"
                value={opt.value}
                checked={selected}
                onChange={() => onChange(opt.value)}
                className="sr-only"
              />
              <IonIcon icon={opt.icon} className={selected ? "text-[#E3C891]" : "text-[#A8854A]"} />
              {opt.label}
            </label>
          );
        })}
      </div>
    </FormCard>
  );
}
