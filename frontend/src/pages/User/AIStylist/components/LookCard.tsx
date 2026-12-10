import Button from "../../../../components/Button";
import type { StylistLook } from "../../../../types/stylist";

const CATEGORY_LABEL: Record<string, string> = {
  top: "เสื้อ",
  bottom: "กางเกง/กระโปรง",
  dress: "เดรส",
  set: "ชุดเซ็ต",
  accessories: "เครื่องประดับ",
};

const formatPrice = (price: number | null) =>
  price === null ? null : `฿${price.toLocaleString("th-TH")}`;

type LookCardProps = {
  look: StylistLook;
  bodyTypeLabel: string;
  onTryOn: (productIds: string[]) => void;
};

export default function LookCard({ look, bodyTypeLabel, onTryOn }: LookCardProps) {
  // ชิ้นหลัก (ไม่ใช่ accessories) แสดงเป็นรูปใหญ่ — ชุดชิ้นเดียวเต็มกรอบ, เสื้อ+กางเกงแบ่งครึ่ง
  const mainItems = look.items.filter((item) => item.category !== "accessories");
  const accessories = look.items.filter((item) => item.category === "accessories");
  const total = look.items.reduce((sum, item) => sum + (item.price ?? 0), 0);

  return (
    <div className="rounded-xl border border-[#DCC3B3] overflow-hidden bg-white flex flex-col">
      <div className={`grid h-56 gap-px bg-[#DCC3B3] ${mainItems.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {mainItems.map((item) => (
          <div key={item.id} className="bg-primary flex items-center justify-center overflow-hidden">
            {item.image_url ? (
              <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <span className="text-sm text-secondary/30">ไม่มีรูป</span>
            )}
          </div>
        ))}
      </div>

      <div className="p-4 flex flex-1 flex-col gap-2">
        <p className="font-semibold text-[#49352D]">{look.name}</p>
        <p className="text-xs text-secondary/60">เหมาะกับ {bodyTypeLabel}</p>
        {look.reason && <p className="text-sm text-[#685246]">{look.reason}</p>}

        <ul className="mt-1 flex flex-col gap-1.5 border-t border-[#DCC3B3]/60 pt-2">
          {[...mainItems, ...accessories].map((item) => (
            <li key={item.id} className="flex items-center gap-2 text-xs">
              {item.category === "accessories" && item.image_url && (
                <img src={item.image_url} alt="" className="h-8 w-8 rounded object-cover" loading="lazy" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-[#49352D]">{item.name}</p>
                <p className="text-secondary/60">
                  {CATEGORY_LABEL[item.category] ?? item.category} · {item.brand_name}
                </p>
              </div>
              {formatPrice(item.price) && (
                <span className="shrink-0 text-[#49352D]">{formatPrice(item.price)}</span>
              )}
            </li>
          ))}
        </ul>

        {total > 0 && (
          <p className="text-right text-sm font-semibold text-[#49352D]">
            รวม {formatPrice(total)}
          </p>
        )}

        <Button
          variant="secondary"
          size="sm"
          className="mt-auto w-full rounded-lg"
          onClick={() => onTryOn(look.items.map((item) => item.id))}
        >
          ลองใส่ชุดนี้
        </Button>
      </div>
    </div>
  );
}
