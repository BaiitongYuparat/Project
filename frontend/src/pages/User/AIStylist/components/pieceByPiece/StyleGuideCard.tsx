import DressForm from "../DressForm";
import type { BodyZone } from "./pickerLogic";
import type { StyleGuide } from "./styleGuide";

type StyleGuideCardProps = {
  guide: StyleGuide | null;
  bodyType: string;
  bust: number | string | null;
  waist: number | string | null;
  hip: number | string | null;
  /** โซนที่ต้องเรืองแสง (การ์ดสินค้าที่ชี้อยู่) — null = ไม่ได้ชี้การ์ดไหน */
  activeZone: BodyZone | null;
};

// ข้อความข้างหุ่น — เปลี่ยนตามการ์ดที่ชี้
const ZONE_HINT: Record<BodyZone, string> = {
  upper: "ชิ้นนี้ทำงานกับช่วงไหล่และหน้าอก",
  lower: "ชิ้นนี้ทำงานกับช่วงเอวและสะโพก",
  full: "ชิ้นนี้จัดสัดส่วนทั้งตัว",
};
const DEFAULT_HINT = "ชี้ที่สินค้าแต่ละชิ้น เพื่อดูว่ามันทำงานกับส่วนไหนของตัวคุณ";

// ป้ายกำกับแผง — หัวข้อทั้ง 3 ระดับในกล่องนี้ใช้สไตล์เดียวกัน (12.5px ปกติ เว้นระยะกว้าง)
const LABEL_CLASS =
  "font-sans text-[12.5px] font-normal leading-none tracking-[0.14em] text-[#A08C7E]";

function GuideList({
  title,
  items,
  mark,
  markClass,
}: {
  title: string;
  items: string[];
  mark: string;
  markClass: string;
}) {
  return (
    <div>
      <p className={LABEL_CLASS}>{title}</p>
      <ul className="mt-2.5 flex flex-col gap-[5px]">
        {items.map((item) => (
          // คอลัมน์ซ้ายกว้างคงที่ 14px — บรรทัดที่สองของข้อความตรงกับบรรทัดแรก
          <li
            key={item}
            className="grid grid-cols-[14px_1fr] items-start text-[13.5px] leading-[1.5] text-[#49352D]"
          >
            <span aria-hidden className={markClass}>
              {mark}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** กล่อง "คู่มือทรง___" — หุ่นตัวเดียวกับแบนเนอร์ (ย่อ) + ควรใส่ / ควรเลี่ยง จากตาราง styleGuide */
export default function StyleGuideCard({
  guide,
  bodyType,
  bust,
  waist,
  hip,
  activeZone,
}: StyleGuideCardProps) {
  return (
    // text-left ทับ #root { text-align: center } ของทั้งแอป
    <section className="rounded-[20px] border border-[#E8D6C5] bg-[#FCF8F3] px-[18px] py-4 text-left font-sans shadow-sm shadow-[#241C16]/5">
      <p className={LABEL_CLASS}>คู่มือทรง{guide?.name ?? ""}</p>

      {/* แถวหุ่น: หุ่นซ้าย 62px + ข้อความขวา */}
      <div className="mt-3 flex items-start gap-3 border-b border-dashed border-[#DCC3B3] pb-3">
        <DressForm
          compact
          highlightZone={activeZone}
          bust={bust}
          waist={waist}
          hip={hip}
          bodyType={bodyType}
          className="h-auto w-[62px] shrink-0"
        />
        <p className="pt-1 text-[13px] leading-[1.5] text-[#8A7465]" aria-live="polite">
          {activeZone ? ZONE_HINT[activeZone] : DEFAULT_HINT}
        </p>
      </div>

      {guide ? (
        <div className="mt-3.5 flex flex-col gap-4">
          <GuideList title="ควรใส่" items={guide.wear} mark="✓" markClass="text-[#6E7B45]" />
          <GuideList title="ควรเลี่ยง" items={guide.avoid} mark="✕" markClass="text-[#A35D50]" />
        </div>
      ) : (
        <p className="mt-3.5 text-[13.5px] leading-[1.5] text-[#8A7465]">
          ยังไม่มีคู่มือสำหรับรูปร่างนี้
        </p>
      )}
    </section>
  );
}
