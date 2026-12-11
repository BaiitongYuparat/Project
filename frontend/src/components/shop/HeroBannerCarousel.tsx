import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { IonIcon } from "@ionic/react";
import { arrowForward, chevronBack, chevronForward } from "ionicons/icons";

type Align = "left" | "center" | "right";

type Banner = {
  badge: string;
  titleLine1: string;
  titleHighlight: string;
  /** แสดงคำไฮไลต์เป็นตัวเอียงแบบ serif (เหมาะกับคำภาษาอังกฤษ เช่นชื่อแบรนด์) */
  highlightSerif?: boolean;
  description: string;
  ctaLabel: string;
  ctaLink: string;
  /** จุดเด่นสั้น ๆ — ชิดซ้าย/ขวาจะลอยเป็นการ์ดด้านข้าง, กึ่งกลางจะเรียงเป็นแท็กใต้คำอธิบาย */
  highlights?: string[];

  /** ตำแหน่งข้อความ: ชิดซ้าย / กลาง / ชิดขวา */
  align: Align;
  /** โทนพื้นหลัง ใช้เลือกสีลูกศร/จุดให้ตัดกับพื้น */
  tone: "dark" | "light";

  /** พื้นหลังของแบนเนอร์นี้ (Tailwind gradient) */
  bgClass: string;
  /** ลวดลายตกแต่งเฉพาะแบนเนอร์นี้ */
  decor: ReactNode;

  badgeClass: string;
  titleClass: string;
  accentClass: string;
  descClass: string;
  ctaClass: string;
  chipClass: string;
};

// แก้ไข / เพิ่ม / ลบ
const banners: Banner[] = [
  // ชิดซ้าย
  {
    badge: "Become Our Partner",
    titleLine1: "เติบโตไปพร้อมกับ",
    titleHighlight: "LongDress",
    highlightSerif: true,
    description:
      "ให้ร้านค้าของคุณเป็นที่รู้จักมากขึ้น เปิดโอกาสให้ลูกค้าได้ค้นพบสินค้า และทดลองสวมใส่เสื้อผ้าด้วยเทคโนโลยี AI ก่อนตัดสินใจซื้อ",
    ctaLabel: "สมัครเป็นร้านค้าเลย",
    ctaLink: "/brand/register",
    highlights: ["AI Virtual Try-On", "วิเคราะห์รูปร่างลูกค้า", "จัดการร้านได้เอง"],
    align: "left",
    tone: "dark",
    bgClass: "bg-gradient-to-br from-[#5A463B] via-[#3B2C25] to-[#241A15]",
    decor: (
      <>
        <div className="pointer-events-none absolute -right-16 -top-24 h-80 w-80 rounded-full bg-[#C9A66B]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#A77D65]/30 blur-3xl" />
        <div className="pointer-events-none absolute right-[8%] top-1/2 hidden h-80 w-80 -translate-y-1/2 rounded-full border border-[#C9A66B]/25 md:block" />
        <div className="pointer-events-none absolute right-[13%] top-1/2 hidden h-56 w-56 -translate-y-1/2 rounded-full border border-[#C9A66B]/15 bg-white/[0.03] md:block" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C9A66B]/50 to-transparent" />
      </>
    ),
    badgeClass: "border-[#C9A66B]/40 bg-[#C9A66B]/10 text-[#E3C891]",
    titleClass: "text-[#F7F1E6]",
    accentClass: "text-[#E3C891]",
    descClass: "text-[#F7F1E6]/75",
    ctaClass:
      "bg-gradient-to-b from-[#D9B97E] to-[#B8945A] text-[#2A1F1A] shadow-[0_10px_30px_-10px_rgba(201,166,107,0.7)] hover:brightness-105",
    chipClass: "border-white/10 bg-white/[0.06] text-[#F7F1E6]",
  },

  // กึ่งกลาง
  {
    badge: "AI Virtual Try-On",
    titleLine1: "ลองใส่ก่อนซื้อ",
    titleHighlight: "ด้วยเทคโนโลยี AI",
    description:
      "เลือกชิ้นที่ถูกใจแล้วลองสวมใส่ได้ทันที ช่วยให้มั่นใจก่อนตัดสินใจซื้อ ลดปัญหาสั่งแล้วไม่ใช่",
    ctaLabel: "เริ่มลองเลย",
    ctaLink: "/tryon",
    highlights: ["เสื้อ", "กางเกง", "เดรส", "เครื่องประดับ"],
    align: "center",
    tone: "light",
    bgClass: "bg-gradient-to-b from-[#FFF8F3] via-[#FBE6DB] to-[#F3CDBE]",
    decor: (
      <>
        <div className="pointer-events-none absolute -left-24 -top-28 h-80 w-80 rounded-full bg-[#F4B9A6]/40 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-[#E9A38F]/35 blur-2xl" />
        <div className="pointer-events-none absolute left-[10%] bottom-12 hidden h-24 w-24 rounded-full border-2 border-dashed border-[#C98F86]/50 md:block" />
        <div className="pointer-events-none absolute right-[10%] top-14 hidden h-16 w-16 rounded-full border border-[#C98F86]/40 md:block" />
        <div className="pointer-events-none absolute right-[16%] top-24 hidden h-2.5 w-2.5 rounded-full bg-[#C98F86] md:block" />
        <div className="pointer-events-none absolute left-[18%] top-14 hidden h-2 w-2 rounded-full bg-[#C98F86]/70 md:block" />
        <div className="pointer-events-none absolute right-[22%] bottom-16 hidden h-2 w-2 rounded-full bg-[#C98F86]/60 md:block" />
      </>
    ),
    badgeClass: "border-[#C98F86]/40 bg-white/70 text-[#8A4F52]",
    titleClass: "text-[#4A2F31]",
    accentClass: "text-[#B85F57]",
    descClass: "text-[#7A5557]",
    ctaClass:
      "bg-gradient-to-b from-[#6A4649] to-[#4A2F31] text-white shadow-[0_10px_30px_-12px_rgba(74,47,49,0.7)] hover:brightness-110",
    chipClass: "border-[#C98F86]/30 bg-white/60 text-[#6A4649]",
  },
];

const alignStyles: Record<Align, { wrap: string; inner: string; desc: string }> = {
  left: { wrap: "justify-start text-left", inner: "items-start", desc: "mr-auto" },
  center: { wrap: "justify-center text-center", inner: "items-center", desc: "mx-auto" },
  right: { wrap: "justify-end text-right", inner: "items-end", desc: "ml-auto" },
};

const AUTO_PLAY_MS = 4000;

export default function HeroBannerCarousel() {
  const navigate = useNavigate();
  // position: 0..total — ตำแหน่ง total คือ "สำเนา" ของสไลด์แรกที่ต่อท้ายไว้
  // ใช้ให้เลื่อนไปข้างหน้าต่อเนื่อง แล้วค่อยสลับกลับ 0 แบบไม่มีแอนิเมชัน
  const [position, setPosition] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);

  const total = banners.length;
  const current = position % total; // สไลด์จริงที่กำลังแสดง
  const slides = [...banners, banners[0]];

  const next = useCallback(() => {
    setAnimate(true);
    setPosition((prev) => (prev >= total ? prev : prev + 1));
  }, [total]);

  const prev = useCallback(() => {
    setAnimate(true);
    setPosition((p) => (p <= 0 ? total - 1 : p - 1));
  }, [total]);

  const goTo = useCallback((index: number) => {
    setAnimate(true);
    setPosition(index);
  }, []);

  // ถึงสำเนาสไลด์แรกแล้ว → สลับกลับไปสไลด์จริงตำแหน่ง 0 โดยไม่มีแอนิเมชัน
  useEffect(() => {
    if (position !== total) return;

    const id = setTimeout(() => {
      setAnimate(false);
      setPosition(0);
    }, 720); // นานกว่า duration-700 เล็กน้อย

    return () => clearTimeout(id);
  }, [position, total]);

  // เปิดแอนิเมชันคืนหลังสลับกลับ
  useEffect(() => {
    if (animate) return;

    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setAnimate(true));
    });

    return () => cancelAnimationFrame(id);
  }, [animate]);

  // เลื่อนอัตโนมัติไปข้างหน้าอย่างเดียว
  useEffect(() => {
    if (paused || total <= 1) return;

    const timer = setInterval(next, AUTO_PLAY_MS);

    return () => clearInterval(timer);
  }, [paused, total, position, next]);

  // สีปุ่มลูกศร/จุด ตามโทนของสไลด์ปัจจุบัน
  const isLightTone = banners[current].tone === "light";
  const arrowClass = isLightTone
    ? "bg-white/70 text-[#4A2F31] ring-[#4A2F31]/10 hover:bg-white"
    : "bg-white/10 text-[#F7F1E6] ring-white/20 hover:bg-white/20";
  const dotActive = isLightTone ? "bg-[#4A2F31]" : "bg-[#E3C891]";
  const dotIdle = isLightTone
    ? "bg-[#4A2F31]/25 hover:bg-[#4A2F31]/50"
    : "bg-white/30 hover:bg-white/60";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="แบนเนอร์แนะนำ"
      className="relative mb-8 overflow-hidden rounded-3xl shadow-[0_24px_50px_-28px_rgba(59,44,37,0.55)] ring-1 ring-[#3B2C25]/10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* Slides Track */}
      <div
        className={`flex ${animate ? "transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]" : ""}`}
        style={{ transform: `translateX(-${position * 100}%)` }}
      >
        {slides.map((banner, index) => {
          const a = alignStyles[banner.align];
          const isActive = index === position;
          const sideChips = banner.align !== "center" && banner.highlights?.length;

          return (
            <div
              key={index}
              className={`relative flex min-h-[360px] w-full shrink-0 items-center overflow-hidden md:min-h-[420px] ${banner.bgClass}`}
              aria-hidden={!isActive}
              inert={!isActive || undefined}
            >
              {banner.decor}

              {/* การ์ดจุดเด่นลอยด้านข้าง (จอกว้าง) */}
              {sideChips ? (
                <div
                  className={`pointer-events-none absolute top-1/2 z-10 hidden -translate-y-1/2 flex-col gap-3 lg:flex ${
                    banner.align === "left" ? "right-[11%] items-end" : "left-[11%] items-start"
                  }`}
                >
                  {banner.highlights!.map((h, i) => (
                    <div
                      key={h}
                      className={`flex items-center gap-3 rounded-2xl border px-5 py-3 text-sm font-medium shadow-[0_12px_30px_-12px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all duration-700 ${banner.chipClass} ${
                        isActive ? "translate-x-0 opacity-100" : "translate-x-6 opacity-0"
                      }`}
                      style={{
                        transitionDelay: isActive ? `${200 + i * 120}ms` : "0ms",
                        marginRight: banner.align === "left" ? `${(i % 2) * 2.5}rem` : undefined,
                        marginLeft: banner.align === "right" ? `${(i % 2) * 2.5}rem` : undefined,
                      }}
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C9A66B]/20 text-xs text-[#E3C891]">
                        ✦
                      </span>
                      {h}
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Text Content */}
              <div className={`relative z-10 flex w-full px-10 pb-16 pt-12 md:px-20 ${a.wrap}`}>
                <div
                  className={`flex max-w-xl flex-col transition-all duration-700 ${a.inner} ${
                    isActive ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
                  }`}
                  style={{ transitionDelay: isActive ? "120ms" : "0ms" }}
                >
                  <div
                    className={`mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 backdrop-blur-sm ${banner.badgeClass}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">
                      {banner.badge}
                    </span>
                  </div>

                  <h2 className={`text-3xl font-bold leading-tight md:text-5xl ${banner.titleClass}`}>
                    {banner.titleLine1}
                    <br />
                    <span
                      className={`${banner.accentClass} ${
                        banner.highlightSerif ? "font-serif text-4xl font-normal italic md:text-6xl" : ""
                      }`}
                    >
                      {banner.titleHighlight}
                    </span>
                  </h2>

                  <p className={`mt-5 max-w-lg text-sm leading-7 md:text-base ${a.desc} ${banner.descClass}`}>
                    {banner.description}
                  </p>

                  {/* แท็กจุดเด่นแบบเรียงแถว (สไลด์กึ่งกลาง หรือจอเล็ก) */}
                  {banner.highlights?.length ? (
                    <ul
                      className={`mt-5 flex flex-wrap gap-2 ${banner.align === "center" ? "justify-center" : "lg:hidden"}`}
                    >
                      {banner.highlights.map((h) => (
                        <li
                          key={h}
                          className={`rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-sm ${banner.chipClass}`}
                        >
                          {h}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="mt-7">
                    <button
                      type="button"
                      className={`group inline-flex items-center justify-center rounded-full px-8 py-3 text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] md:text-base ${banner.ctaClass}`}
                      onClick={() => navigate(banner.ctaLink)}
                    >
                      {banner.ctaLabel}
                      <IonIcon
                        icon={arrowForward}
                        className="ml-2 transition-transform duration-300 group-hover:translate-x-1"
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {total > 1 && (
        <>
          {/* Prev / Next */}
          <button
            type="button"
            aria-label="แบนเนอร์ก่อนหน้า"
            onClick={prev}
            className={`absolute left-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full ring-1 ring-inset backdrop-blur-md transition md:flex ${arrowClass}`}
          >
            <IonIcon icon={chevronBack} />
          </button>
          <button
            type="button"
            aria-label="แบนเนอร์ถัดไป"
            onClick={next}
            className={`absolute right-2 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full ring-1 ring-inset backdrop-blur-md transition md:right-3 md:h-10 md:w-10 ${arrowClass}`}
          >
            <IonIcon icon={chevronForward} />
          </button>

          {/* Dots */}
          <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 gap-2">
            {banners.map((_, index) => (
              <button
                key={index}
                type="button"
                aria-label={`ไปยังแบนเนอร์ที่ ${index + 1}`}
                aria-current={index === current || undefined}
                onClick={() => goTo(index)}
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  index === current ? `w-8 ${dotActive}` : `w-1.5 ${dotIdle}`
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
