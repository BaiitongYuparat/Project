import type { ReactNode } from "react";
import { IonIcon } from "@ionic/react";

interface Props {
  icon: string;
  title: string;
  desc?: ReactNode;
  /** ปุ่ม/การกระทำด้านล่าง (ไม่ส่ง = ไม่แสดง) */
  action?: ReactNode;
}

/** กล่องว่างโทนทอง — ใช้ในหน้า "ชุดของฉัน" */
export default function EmptyState({ icon, title, desc, action }: Props) {
  return (
    <div className="relative overflow-hidden rounded-[28px] border border-dashed border-[#C9A66B]/40 bg-white/70 px-6 py-16 text-center backdrop-blur">
      <span className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-[#C9A66B]/15" />
      <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#FBF7EF] to-[#F0E2CC] text-[#A8854A] ring-1 ring-inset ring-[#C9A66B]/30">
        <IonIcon icon={icon} className="text-3xl" />
      </span>
      <p className="text-base font-semibold text-secondary">{title}</p>
      {desc && <p className="mx-auto mt-1 max-w-sm text-sm text-secondary/60">{desc}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
