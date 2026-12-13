import type { BodyData } from "../../../services/bodyService";
import DressForm from "../AIStylist/components/DressForm";

type Props = { body: BodyData | null; bodyType?: string };

/** ภาพหุ่นช่างตัดตามสัดส่วนจริงของผู้ใช้ — เต็มช่องที่วาง */
export default function BodyFigure({ body, bodyType }: Props) {
  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#F5EDDD] to-[#E9DCC4] p-6">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#C9A66B]/40" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#C9A66B]/25" />
      <div className="relative w-full max-w-[440px]">
        <DressForm
          bust={body?.chest ?? null}
          waist={body?.waist ?? null}
          hip={body?.hips ?? null}
          bodyType={bodyType}
          className="h-auto w-full"
        />
      </div>
    </div>
  );
}
