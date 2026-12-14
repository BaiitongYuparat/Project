import type { StylistLook } from "../../../../types/stylist";
import Button from "../../../../components/Button";
import FavoriteButton from "../../../../components/shop/FavoriteButton";
import { formatPrice, lookCategoryLabel, lookTotal, mainItemsOf, summarizeItems } from "./lookUtils";
import { imageBgClass, itemCardClass } from "./stylistTheme";

type LookCardProps = {
  look: StylistLook;
  onOpen: (look: StylistLook) => void;
  onTryOn: (productIds: string[]) => void;
  /** กดถูกใจแล้ว (บันทึกไว้ใน My Outfit → ลุค) */
  liked: boolean;
  onToggleLike: (look: StylistLook) => void;
};

// กดการ์ด = เปิดรายละเอียดลุค, กด "ลองใส่" = ไปหน้า Try-On พร้อมทุกชิ้นในลุค
export default function LookCard({ look, onOpen, onTryOn, liked, onToggleLike }: LookCardProps) {
  const mainItems = mainItemsOf(look);
  const total = lookTotal(look);

  return (
    <article className="group min-w-0 cursor-pointer" onClick={() => onOpen(look)}>
      <div className={itemCardClass}>
        {/* Image — ชุดชิ้นเดียวเต็มกรอบ, เสื้อ+กางเกงแบ่งครึ่ง */}
        <div
          className={`relative grid aspect-[4/3] gap-px overflow-hidden rounded-[16px] bg-white ${
            mainItems.length > 1 ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          {mainItems.map((item) => (
            <div key={item.id} className={`flex items-center justify-center overflow-hidden ${imageBgClass}`}>
              {item.image_url ? (
                <img
                  src={item.image_url}
                  alt={item.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              ) : (
                <span className="text-sm text-[#947D6D]">
                  {lookCategoryLabel(item.category)}
                </span>
              )}
            </div>
          ))}

          {/* แถบไล่เงาด้านล่างรูปตอน hover */}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#2A1F1A]/25 to-transparent opacity-0 transition duration-300 group-hover:opacity-100" />

          {/* จำนวนชิ้นในลุค */}
          <span className="absolute left-2 top-2 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[#503C32] backdrop-blur-sm">
            {look.items.length} ชิ้น
          </span>

          {/* ถูกใจ → บันทึกลุคไว้ใน My Outfit */}
          <FavoriteButton
            active={liked}
            onToggle={() => onToggleLike(look)}
            label={liked ? "เลิกถูกใจลุคนี้" : "ถูกใจลุคนี้"}
          />
        </div>

        {/* Information */}
        <div className="px-1.5 pb-1.5 pt-3">
          <p className="truncate text-sm font-semibold text-[#49352D]">{look.name}</p>

          <p className="mt-1 truncate text-xs text-[#9A8577]">{summarizeItems(look.items)}</p>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="font-semibold text-[#49352D]">
              {total > 0 ? formatPrice(total) : "-"}
            </span>

            <Button
              variant="primary"
              size="sm"
              onClick={(e) => {
                // กันการเปิดรายละเอียดลุคตอนกดปุ่มลองใส่
                e.stopPropagation();
                onTryOn(look.items.map((item) => item.id));
              }}
              className="shrink-0"
            >
              ลองใส่
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
