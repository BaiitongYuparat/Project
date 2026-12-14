import Button from "../../../../components/Button";
import { useModalDismiss } from "../../../../hooks/useModalDismiss";
import type { StylistLook } from "../../../../types/stylist";
import { formatPrice, lookCategoryLabel, lookTotal } from "./lookUtils";
import { focusRingClass, imageBgClass, itemCardClass, noticeClass } from "./stylistTheme";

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
  useModalDismiss(true, onClose);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#2A1F1A]/50 px-4 py-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={look.name}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col animate-login-pop overflow-hidden rounded-[28px] bg-[#FAF7F4] text-left shadow-[0_30px_60px_-30px_rgba(59,44,37,0.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-secondary/10 bg-white px-6 py-5">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-[#A8854A]">Your Look</p>
            <h3 className="mt-1 text-lg font-semibold text-secondary">{look.name}</h3>
            <p className="mt-0.5 text-xs text-[#8A7F72]">
              ลุค{occasion} · เหมาะกับ {bodyTypeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xl text-secondary/60 transition hover:bg-primary hover:text-secondary ${focusRingClass}`}
          >
            ×
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
          {look.reason && (
            <p className={`px-4 py-3 leading-relaxed ${noticeClass}`}>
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
                <div className={itemCardClass}>
                  <div className={`relative aspect-[4/3] overflow-hidden rounded-[16px] ${imageBgClass}`}>
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-[#947D6D]">
                        {lookCategoryLabel(item.category)}
                      </div>
                    )}
                    <span className="absolute left-2 top-2 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[#503C32] backdrop-blur-sm">
                      {lookCategoryLabel(item.category)}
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
        <div className="flex items-center justify-between gap-4 border-t border-secondary/10 bg-white px-6 py-4">
          <p className="text-sm text-[#8A7F72]">
            รวม {look.items.length} ชิ้น
            {total > 0 && (
              <span className="ml-2 text-base font-semibold text-secondary">{formatPrice(total)}</span>
            )}
          </p>
          <Button
            variant="primary"
            onClick={() => onTryOn(look.items.map((item) => item.id))}
            className="shrink-0"
          >
            ลองใส่ทั้งลุค
          </Button>
        </div>
      </div>
    </div>
  );
}
