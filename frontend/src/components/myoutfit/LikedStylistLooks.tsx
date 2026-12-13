import type { Product } from "../../services/productService";
import type { LikedStylistLook } from "../../store/stylistLikesSlice";
import type { StylistLook } from "../../types/stylist";
import LookCard from "../../pages/User/AIStylist/components/LookCard";

interface LikedStylistLooksProps {
  looks: LikedStylistLook[];
  /** สินค้าที่หน้าโหลดอยู่แล้ว — ใช้เติมชื่อ/ราคา/รูปของแต่ละชิ้น */
  products: Product[];
  onUnlike: (look: LikedStylistLook) => void;
  onTryOn: (productIds: string[]) => void;
}

/** แปลงลุคที่ถูกใจให้เป็นรูปแบบเดียวกับการ์ดลุคหน้า AI Stylist (ชิ้นที่ร้านปิดไปแล้วจะไม่แสดง) */
const toStylistLook = (liked: LikedStylistLook, products: Product[]): StylistLook => ({
  name: liked.name,
  reason: liked.reason,
  source: "ai",
  items: liked.productIds.flatMap((id) => {
    const product = products.find((p) => p.id === id);
    if (!product) return [];
    return [
      {
        id: product.id,
        name: product.name,
        category: product.category,
        price: Number(product.price),
        image_url: product.images?.[0]?.image_url ?? null,
        brand_name: product.shop_name,
        brand_slug: null,
      },
    ];
  }),
});

/** My Outfit → "ลุค AI Stylist": ลุคที่กดถูกใจจาก Mix & Match (การ์ดเดียวกับหน้า AI Stylist) */
export default function LikedStylistLooks({ looks, products, onUnlike, onTryOn }: LikedStylistLooksProps) {
  if (looks.length === 0) {
    return (
      <div className="py-20 text-center text-secondary/60">
        ยังไม่มีลุคที่ถูกใจ กดหัวใจบนลุคในหน้า AI Stylist เพื่อเก็บไว้ที่นี่
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10 xl:grid-cols-4">
      {looks.map((liked) => {
        const look = toStylistLook(liked, products);
        return (
          <div key={liked.id} className="flex flex-col gap-1">
            <LookCard
              look={look}
              liked
              onToggleLike={() => onUnlike(liked)}
              onOpen={() => onTryOn(look.items.map((item) => item.id))}
              onTryOn={onTryOn}
            />
            <p className="px-1.5 text-xs text-secondary/50">
              ลุค{liked.occasion}
              {look.items.length < liked.productIds.length &&
                ` · ${liked.productIds.length - look.items.length} ชิ้นไม่มีขายแล้ว`}
            </p>
          </div>
        );
      })}
    </div>
  );
}
