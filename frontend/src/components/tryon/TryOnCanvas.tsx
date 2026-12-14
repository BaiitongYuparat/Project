import { useState, type ReactNode } from "react";

import type { Product } from "../../services/productService";
import {
  ANGLES,
  colorOf,
  garmentImage,
  formatPrice,
  type Angle,
  type ColorSelection,
  type TryOnSubject,
} from "./types";

const iconProps = {
  width: 28,
  height: 28,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const PersonIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" />
  </svg>
);

const UsersIcon = () => (
  <svg {...iconProps}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M17 14c2.2 0 4 1.8 4 4" />
  </svg>
);

type CompareView = "after" | "before" | "compare";

const COMPARE_VIEWS: { key: CompareView; label: string }[] = [
  { key: "after", label: "หลัง" },
  { key: "before", label: "ก่อน" },
  { key: "compare", label: "เทียบกัน" },
];

interface Props {
  subject: TryOnSubject | null;
  angle: Angle;
  garments: Product[];
  onRemove: (productId: string) => void;
  colorSelection: ColorSelection;
  onColorChange: (productId: string, colorId: string) => void;
  /** ภาพผลลัพธ์จาก AI (ตรงกับตัวเลือกปัจจุบัน) — ถ้าไม่มีจะแสดงรูปโมเดลเดิม */
  resultUrl?: string | null;
  /** รูปก่อนลองใส่ (โมเดล/มุมเดียวกับภาพผลลัพธ์) — มีค่าเมื่อเทียบก่อน/หลังได้ */
  beforeUrl?: string | null;
  /** ชื่อโมเดล · มุม ของภาพผลลัพธ์ (อาจไม่ตรงกับที่เลือกอยู่ตอนนี้) */
  resultLabel?: string;
  generating?: boolean;
  /** แถบเลือกผู้ลอง (ModelPicker) — แสดงใต้หัวข้อเมื่อเลือกโหมดแล้ว */
  header?: ReactNode;
  /** true = ยังไม่ได้เลือกโหมด → แสดงหน้าเลือก "รูปของฉัน / โมเดล" */
  choosing?: boolean;
  onPickMode?: (mode: "model" | "me") => void;
}

export default function TryOnCanvas({
  subject,
  angle,
  garments,
  onRemove,
  colorSelection,
  onColorChange,
  resultUrl = null,
  beforeUrl = null,
  resultLabel,
  generating = false,
  header,
  choosing = false,
  onPickMode,
}: Props) {
  const angleLabel = ANGLES.find((a) => a.key === angle)?.label;

  // มุมมองภาพผลลัพธ์ — ได้ภาพใหม่เมื่อไหร่ให้กลับไปที่ "หลัง"
  const [view, setView] = useState<CompareView>("after");
  const [viewFor, setViewFor] = useState(resultUrl);
  if (viewFor !== resultUrl) {
    setViewFor(resultUrl);
    setView("after");
  }

  const canCompare = !!resultUrl && !!beforeUrl && !generating;
  const shownView: CompareView = canCompare ? view : "after";
  const showBefore = shownView === "before";
  const image = showBefore ? beforeUrl : resultUrl ?? subject?.images[angle] ?? null;
  const caption = showBefore
    ? `ก่อน · ${subject?.name ?? ""} · ${angleLabel ?? ""}`
    : resultUrl
      ? `${canCompare ? "หลัง · " : ""}${resultLabel ?? ""} · ภาพจาก AI`
      : `${subject?.name} · ${angleLabel}`;

  return (
    <div className="relative isolate flex min-h-[320px] flex-col overflow-hidden rounded-[28px] bg-gradient-to-br from-[#F3E9DE] via-[#EFE3D8] to-[#E6D5C3] p-3 shadow-[0_30px_60px_-35px_rgba(59,44,37,0.45)] ring-1 ring-[#C9A66B]/15 min-[340px]:p-4 min-[400px]:min-h-[400px] sm:p-6 lg:min-h-[720px]">
      {/* วงแหวนทองตกแต่ง */}
      <div className="pointer-events-none absolute -right-24 -top-24 -z-10 h-72 w-72 rounded-full border border-[#C9A66B]/25" />
      <div className="pointer-events-none absolute -right-10 -top-10 -z-10 h-44 w-44 rounded-full border border-[#C9A66B]/20" />
      <div className="pointer-events-none absolute -bottom-32 -left-24 -z-10 h-80 w-80 rounded-full bg-white/40 blur-3xl" />

      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#C9A66B]" />
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-secondary">พื้นที่ลองใส่</span>
        </span>
        <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-[#7A5C2E] ring-1 ring-inset ring-[#C9A66B]/30">
          {garments.length} ชิ้น
        </span>
      </div>

      {header && <div className="mt-3">{header}</div>}

      {canCompare && (
        <div className="-mx-1 mt-4 flex justify-center overflow-x-auto px-1">
          <div
            role="group"
            aria-label="เทียบภาพก่อน/หลัง"
            className="inline-flex shrink-0 rounded-full bg-white/85 p-1 shadow-[0_3px_0_rgba(59,44,37,0.10)]"
          >
            {COMPARE_VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={view === v.key}
                onClick={() => setView(v.key)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition sm:px-4 ${
                  view === v.key ? "bg-[#3B2C25] text-white" : "text-[#332F29] hover:bg-[#F0E9DD]"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-1 items-center justify-center py-4 sm:py-6">
        {choosing ? (
          <div className="w-full max-w-[34rem] text-center">
            <p className="font-display text-lg italic text-[#A8854A]">Step 01</p>
            <p className="mt-1 text-xl font-semibold text-[#332F29] sm:text-2xl md:text-3xl">ใครจะเป็นคนลอง?</p>
            <p className="mt-2 text-sm text-[#8A7F72]">เลือกก่อน แล้วค่อยเลือกเสื้อผ้า
              <span className="lg:hidden">{" "}(เลื่อนลงด้านล่าง)</span>
              <span className="hidden lg:inline">{" "}จากแถบด้านซ้าย</span>
            </p>
            <div className="mt-5 grid w-full justify-items-center gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-4">
              {(
                [
                  { mode: "me", icon: <PersonIcon />, title: "ใช้รูปภาพของฉัน", desc: "ลองบนรูปร่างจริงของคุณ" },
                  { mode: "model", icon: <UsersIcon />, title: "เลือกโมเดล", desc: "เลือกโมเดลชาย/หญิง" },
                ] as const
              ).map((o) => (
                <button
                  key={o.mode}
                  type="button"
                  onClick={() => onPickMode?.(o.mode)}
                  className="group flex w-full max-w-[15rem] flex-col items-center gap-2 rounded-[24px] bg-white/85 px-5 py-6 text-center shadow-[0_18px_40px_-24px_rgba(59,44,37,0.45)] ring-1 ring-inset ring-white transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-20px_rgba(168,133,74,0.55)] hover:ring-[#C9A66B]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B] sm:py-8"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#FBF7EF] to-[#F0E2CC] text-secondary ring-1 ring-inset ring-[#C9A66B]/30 transition group-hover:from-[#C9A66B] group-hover:to-[#A8854A] group-hover:text-white">{o.icon}</span>
                  <span className="text-base font-semibold text-[#332F29]">{o.title}</span>
                  <span className="text-xs text-[#8A7F72]">{o.desc}</span>
                </button>
              ))}
            </div>
          </div>
        ) : shownView === "compare" && beforeUrl && resultUrl ? (
          <div className="grid w-full grid-cols-2 gap-2 sm:gap-3">
            {[
              { src: beforeUrl, label: "ก่อน", alt: `${subject?.name ?? ""} ก่อนลองใส่` },
              { src: resultUrl, label: "หลัง", alt: resultLabel ?? "ภาพจาก AI" },
            ].map((p) => (
              <figure key={p.label} className="relative flex min-w-0 justify-center">
                <img
                  src={p.src}
                  alt={p.alt}
                  className="max-h-[34svh] min-[340px]:max-h-[38svh] w-full max-w-full min-[400px]:max-h-[45svh] rounded-[20px] object-contain shadow-[0_18px_48px_rgba(51,47,41,0.12)] sm:max-h-[480px]"
                />
                <figcaption className="absolute left-3 top-3 rounded-full bg-white/85 px-3 py-1 text-xs text-[#332F29]">
                  {p.label}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : image ? (
          <figure className="relative min-w-0 max-w-full">
            <img
              src={image}
              alt={showBefore ? subject?.name : resultUrl ? resultLabel : subject?.name}
              className={`max-h-[42svh] min-[340px]:max-h-[50svh] h-auto w-auto max-w-full min-[400px]:max-h-[60svh] rounded-[20px] object-contain shadow-[0_18px_48px_rgba(51,47,41,0.12)] transition sm:max-h-[560px] ${
                generating ? "opacity-40" : ""
              }`}
            />
            <figcaption className="absolute left-3 top-3 rounded-full bg-white/85 px-3 py-1 text-xs text-[#332F29]">
              {caption}
            </figcaption>
            {generating && (
              <div
                role="status"
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-hidden rounded-[20px]"
              >
                <span className="pointer-events-none absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white/40 to-transparent" />
                <span className="relative h-12 w-12">
                  <span className="absolute inset-0 rounded-full border-2 border-[#C9A66B]/25" />
                  <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#A8854A]" />
                </span>
                <span className="relative rounded-full bg-white/90 px-4 py-1.5 text-sm text-[#332F29] shadow-sm ring-1 ring-[#C9A66B]/20">
                  AI กำลังสร้างภาพ อาจใช้เวลาราว 10–30 วินาที
                </span>
              </div>
            )}
          </figure>
        ) : (
          <div className="text-center">
            <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/70 text-[#A8854A] ring-1 ring-inset ring-[#C9A66B]/30">
              <PersonIcon />
            </span>
            <p className="text-2xl font-semibold text-[#8A7F72]">เริ่มจากเลือกโมเดลและเสื้อผ้า</p>
            <p className="mt-3 text-sm text-[#8A7F72]">เลือกชิ้นที่ชอบจากแถบด้านซ้าย แล้วกดสร้างภาพ</p>
          </div>
        )}
      </div>

      {garments.length > 0 && (
        <div className="mb-4 flex flex-wrap justify-center gap-2 sm:gap-3">
          {garments.map((g) => {
            const colorId = colorOf(g, colorSelection);
            const thumb = garmentImage(g, colorId);
            const colors = g.colors ?? [];
            return (
              <div
                key={g.id}
                className="relative w-[76px] shrink-0 overflow-hidden rounded-[18px] border-2 border-white/70 bg-white/85 shadow-[0_3px_0_rgba(59,44,37,0.10)] min-[340px]:w-[88px] min-[360px]:w-[104px] sm:w-[112px]"
              >
                <div className="aspect-square bg-[#F0E9DD]">
                  {thumb ? (
                    <img src={thumb} alt={g.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-[11px] text-[#8A7F72]">
                      ไม่มีรูป
                    </span>
                  )}
                </div>

                <span className="absolute left-1.5 top-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-[#332F29] shadow-sm">
                  {formatPrice(g.price)}
                </span>

                <button
                  type="button"
                  onClick={() => onRemove(g.id)}
                  disabled={generating}
                  aria-label={`เอา ${g.name} ออก`}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#3B2C25]/85 text-sm leading-none text-white transition hover:bg-[#3B2C25] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ×
                </button>

                {colors.length > 1 && (
                  <div
                    className="flex flex-wrap items-center justify-center gap-1 pt-1.5"
                    role="group"
                    aria-label={`สีของ ${g.name}`}
                  >
                    {colors.map((c) => {
                      const active = c.id === colorId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          title={c.name}
                          aria-label={`เลือกสี${c.name}`}
                          aria-pressed={active}
                          disabled={generating}
                          onClick={() => onColorChange(g.id, c.id)}
                          className={`h-4 w-4 rounded-full border transition disabled:cursor-not-allowed ${
                            active
                              ? "border-[#3B2C25] ring-2 ring-[#3B2C25]/30"
                              : "border-[#D9CFC2] hover:border-[#3B2C25]/50"
                          }`}
                          style={{ backgroundColor: c.hex ?? "#EFE3D6" }}
                        />
                      );
                    })}
                  </div>
                )}

                <p className="truncate px-2 py-1.5 text-[11px] font-medium text-[#332F29]">{g.name}</p>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-center text-xs tracking-wide text-[#8A7F72]">
        <span className="font-display italic text-[#A8854A]">AI preview</span> · ภาพจำลองอาจแตกต่างจากสินค้าจริง
      </p>
    </div>
  );
}
