import { useId } from "react";

import {
  DRESS_FORM_LABEL_HEIGHT,
  DRESS_FORM_LABEL_WIDTH,
  DRESS_FORM_TAPE_RY,
  DRESS_FORM_TAPE_TICK_RY,
  buildDressFormShape,
} from "./dressFormShape";

type DressFormProps = {
  /** รอบอก (นิ้ว) — Prisma Decimal อาจส่งมาเป็น string */
  bust: number | string | null;
  /** รอบเอว (นิ้ว) */
  waist: number | string | null;
  /** รอบสะโพก (นิ้ว) */
  hip: number | string | null;
  /** body type จาก AI — ใช้เน้นรูปทรงร่วมกับค่าวัด */
  bodyType?: string | null;
  className?: string;
  /**
   * compact = หุ่นย่อ (ไม่มีสายวัด/ป้ายค่า ครอปเฉพาะตัวหุ่น) — ใช้ในกล่องคู่มือทรง
   * ค่าเริ่มต้น false = หุ่นเต็มในแบนเนอร์ body type
   */
  compact?: boolean;
  /** โซนที่เรืองแสงบนตัวหุ่น (rect ทับ + clip ด้วย path ตัวหุ่น) — null = ไม่เรืองแสง */
  highlightZone?: DressFormZone | null;
};

export type DressFormZone = "upper" | "lower" | "full";

/**
 * หุ่นช่างตัด — path เดียวที่คำนวณจากค่าวัดจริง + body type
 * เปลี่ยนค่า props → รูปทรงเปลี่ยนทันที (ไม่มีรูปทรงตายตัว)
 */
export default function DressForm({
  bust,
  waist,
  hip,
  bodyType,
  className,
  compact = false,
  highlightZone = null,
}: DressFormProps) {
  const clipId = useId();
  const shape = buildDressFormShape({ bust, waist, hip, bodyType });

  // โซนเรืองแสง: บน = ไหล่-อก, ล่าง = เอว-สะโพก, ทั้งตัว
  const split = (shape.y.bust + shape.y.waist) / 2;
  const top = shape.headBase.y;
  const bottom = shape.y.hem + 12;
  const zones: { key: DressFormZone; y1: number; y2: number }[] = [
    { key: "upper", y1: top, y2: split },
    { key: "lower", y1: split, y2: bottom },
    { key: "full", y1: top, y2: bottom },
  ];

  // หุ่นย่อ: ครอปให้เหลือเฉพาะหัว-ตัว-ขาตั้ง (ตัดพื้นที่ป้ายค่าฝั่งขวาออก)
  const viewBox = compact
    ? `${shape.cx - 100} ${shape.headKnob.y - 6} 200 ${shape.shadowEllipse.cy + shape.shadowEllipse.ry - shape.headKnob.y + 12}`
    : `0 0 ${shape.width} ${shape.height}`;

  return (
    <svg
      viewBox={viewBox}
      className={className}
      role="img"
      aria-label="หุ่นช่างตัดที่ปรับรูปทรงตามสัดส่วนและรูปร่างของคุณ"
    >
      <title>หุ่นช่างตัดตามสัดส่วนจริง</title>

      {/* 1. เงาพื้น → ฐานขาตั้ง → เสา (หลังสุด) */}
      <ellipse
        cx={shape.shadowEllipse.cx}
        cy={shape.shadowEllipse.cy}
        rx={shape.shadowEllipse.rx}
        ry={shape.shadowEllipse.ry}
        fill="#EBD6C4"
      />
      <ellipse
        cx={shape.baseEllipse.cx}
        cy={shape.baseEllipse.cy}
        rx={shape.baseEllipse.rx}
        ry={shape.baseEllipse.ry}
        fill="#7E5C46"
      />
      <rect
        x={shape.post.x}
        y={shape.post.y}
        width={shape.post.width}
        height={shape.post.height}
        rx={shape.post.rx}
        fill="#9A7458"
      />

      {/* 2. หัวหุ่นไม้ 2 ชิ้น */}
      <rect
        x={shape.headBase.x}
        y={shape.headBase.y}
        width={shape.headBase.width}
        height={shape.headBase.height}
        rx={shape.headBase.rx}
        fill="#9A7458"
      />
      <rect
        x={shape.headKnob.x}
        y={shape.headKnob.y}
        width={shape.headKnob.width}
        height={shape.headKnob.height}
        rx={shape.headKnob.rx}
        fill="#B4815E"
      />

      {/* 3. ตัวหุ่นเต็ม */}
      <path d={shape.bodyPath} fill="#D4936B" />

      {/* 4. ทับครึ่งซ้าย (path เดียวกัน ปิดที่แกนกลาง) → แสงเงา */}
      <path d={shape.leftHighlightPath} fill="#E3AC83" />

      {/* 5. เส้นขอบตัวหุ่น */}
      <path
        d={shape.bodyPath}
        fill="none"
        stroke="#B4744F"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />

      {/* 6. ตะเข็บเส้นประ */}
      <g fill="none" strokeWidth={1} strokeDasharray="6 7">
        <line
          x1={shape.seams.center.x}
          y1={shape.seams.center.y1}
          x2={shape.seams.center.x}
          y2={shape.seams.center.y2}
          stroke="#C98B64"
        />
        <path d={shape.seams.princessLeft} stroke="#CE9470" />
        <path d={shape.seams.princessRight} stroke="#C2865F" />
        <path d={shape.seams.shoulderLeft} stroke="#C2865F" />
        <path d={shape.seams.shoulderRight} stroke="#C2865F" />
      </g>

      {/* โซนเรืองแสง (ใช้ตอนหุ่นย่อ) — rect ทับ แล้ว clip ด้วย path ตัวหุ่น, ไม่ชี้ = opacity 0 ทั้งหมด */}
      {compact && (
        <>
          <defs>
            <clipPath id={clipId}>
              <path d={shape.bodyPath} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            {zones.map((zone) => (
              <rect
                key={zone.key}
                x={0}
                y={zone.y1}
                width={shape.width}
                height={zone.y2 - zone.y1}
                fill="#FFF6EC"
                style={{
                  opacity: highlightZone === zone.key ? 0.6 : 0,
                  transition: "opacity 220ms ease",
                }}
              />
            ))}
          </g>
        </>
      )}

      {!compact && (
      <>
      {/* 7. สายวัด 3 เส้น (อก / เอว / สะโพก) — ซ้อน 3 ชั้น */}
      {shape.tapes.map((tape) => (
        <g key={tape.key}>
          <ellipse
            cx={shape.cx}
            cy={tape.y}
            rx={tape.rx}
            ry={DRESS_FORM_TAPE_RY}
            fill="none"
            stroke="#FBF3EA"
            strokeWidth={10.5}
          />
          <ellipse
            cx={shape.cx}
            cy={tape.y}
            rx={tape.rx}
            ry={DRESS_FORM_TAPE_RY}
            fill="none"
            stroke="#D8AE8C"
            strokeWidth={0.8}
          />
          <ellipse
            cx={shape.cx}
            cy={tape.y}
            rx={tape.rx}
            ry={DRESS_FORM_TAPE_TICK_RY}
            fill="none"
            stroke="#C78E66"
            strokeWidth={4}
            strokeDasharray="1.3 9"
          />
        </g>
      ))}

      {/* 8. เส้นโยงจากขอบตัวหุ่นไปป้ายฝั่งขวา */}
      {shape.connectors.map((connector) => (
        <line
          key={connector.key}
          x1={connector.x1}
          y1={connector.y1}
          x2={connector.x2}
          y2={connector.y2}
          stroke="#D9BBA3"
          strokeWidth={1}
        />
      ))}

      {/* 9. ป้ายค่า (ชื่อส่วน + ตัวเลขนิ้ว) */}
      {shape.labels.map((label) => (
        <g key={label.key}>
          <rect
            x={label.x}
            y={label.y}
            width={DRESS_FORM_LABEL_WIDTH}
            height={DRESS_FORM_LABEL_HEIGHT}
            rx={15}
            fill="#FFFFFF"
          />
          <text
            x={label.x + 14}
            y={label.y + DRESS_FORM_LABEL_HEIGHT / 2}
            dominantBaseline="central"
            fontSize={12}
            fill="#9A8373"
          >
            {label.label}
          </text>
          <text
            x={label.x + DRESS_FORM_LABEL_WIDTH - 14}
            y={label.y + DRESS_FORM_LABEL_HEIGHT / 2}
            dominantBaseline="central"
            textAnchor="end"
            fontSize={13}
            fontWeight={600}
            fill="#241C16"
          >
            {label.value}
          </text>
        </g>
      ))}
      </>
      )}
    </svg>
  );
}
