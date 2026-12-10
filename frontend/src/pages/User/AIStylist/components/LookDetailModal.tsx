import { useEffect } from "react";
import type { StylistLook } from "../../../../types/stylist";
import { CATEGORY_LABEL, formatPrice, lookTotal } from "./lookUtils";

type LookDetailModalProps = {
  look: StylistLook;
  bodyTypeLabel: string;
  occasion: string;
  onClose: () => void;
  onTryOn: (productIds: string[]) => void;
  /** ไปหน้ารายละเอียดสินค้า — หน้าแม่จด popup ไว้ให้กดย้อนกลับแล้วเปิดลุคนี้คืน */
  onOpenProduct: (productId: string) => void;
};

// รายละเอียดลุค — เหตุผลที่ AI เลือก + ทุกชิ้นในลุค (กดชิ้นไหนไปหน้ารายละเอียดสินค้านั้น)
export default function LookDetailModal({
  look,
  bodyTypeLabel,
  occasion,
  onClose,
  onTryOn,
  onOpenProduct,
}: LookDetailModalProps) {
  const total = lookTotal(look);

  // ปิดด้วย Esc + ล็อก scroll หน้าหลังขณะเปิด
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 py-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={look.name}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DCC3B3]/60 px-6 py-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-[#49352D]">{look.name}</h3>
            <p className="mt-0.5 text-xs text-[#9A8577]">
              ลุค{occasion} · เหมาะกับ {bodyTypeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xl text-[#49352D] transition hover:bg-[#F3E1D4]"
          >
            ×
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
          {look.reason && (
            <p className="rounded-xl bg-[#F3E1D4]/60 px-4 py-3 text-sm leading-relaxed text-[#685246]">
              {look.reason}
            </p>
          )}

          {/* ชิ้นในลุค — การ์ดแบบเดียวกับหน้า home กดแล้วไปหน้ารายละเอียดสินค้า */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {look.items.map((item) => (
              <article
                key={item.id}
                className="group min-w-0 cursor-pointer"
                onClick={() => onOpenProduct(item.id)}
              >
                <div className="overflow-hidden rounded-2xl border border-[#DCC3B3] bg-white p-2 transition-all duration-300 hover:-translate-y-1 hover:border-[#C9A98F] hover:shadow-lg hover:shadow-[#3E2C25]/10">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#F3E1D4]">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-[#947D6D]">
                        {CATEGORY_LABEL[item.category] ?? "สินค้า"}
                      </div>
                    )}
                    <span className="absolute left-2 top-2 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[#503C32] backdrop-blur-sm">
                      {CATEGORY_LABEL[item.category] ?? item.category}
                    </span>
                  </div>

                  <div className="px-1.5 pb-1.5 pt-3">
                    <p className="truncate text-sm font-semibold text-[#49352D]">{item.name}</p>
                    <p className="mt-1 truncate text-xs text-[#9A8577]">{item.brand_name}</p>
                    <p className="mt-2 font-semibold text-[#49352D]">
                      {item.price !== null ? formatPrice(item.price) : "-"}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 border-t border-[#DCC3B3]/60 px-6 py-4">
          <p className="text-sm text-[#685246]">
            รวม {look.items.length} ชิ้น
            {total > 0 && (
              <span className="ml-2 text-base font-semibold text-[#49352D]">{formatPrice(total)}</span>
            )}
          </p>
          <button
            type="button"
            onClick={() => onTryOn(look.items.map((item) => item.id))}
            className="shrink-0 rounded-full bg-[#3E2C25] px-5 py-2 text-sm font-medium text-white transition hover:bg-[#5A443A]"
          >
            ลองใส่ทั้งลุค
          </button>
        </div>
      </div>
    </div>
  );
}
