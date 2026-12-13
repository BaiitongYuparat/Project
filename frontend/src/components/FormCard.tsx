import type { ReactNode } from "react";
import { IonIcon } from "@ionic/react";

type Props = {
  icon: string;
  title: string;
  desc?: string;
  children: ReactNode;
};

/** การ์ดขาวมีหัวข้อ + ไอคอนวงกลมทอง — ใช้แบ่งกลุ่มในหน้าฟอร์ม (แบบเดียวกับแอป) */
export default function FormCard({ icon, title, desc, children }: Props) {
  return (
    <section className="pd-card rounded-[22px] bg-white p-4 text-left sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#C9A66B]/30 bg-[#FBF7EF] text-lg text-[#A8854A]">
          <IonIcon icon={icon} />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold text-secondary">{title}</h3>
          {desc && <p className="mt-0.5 text-xs text-[#8A7F72]">{desc}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
