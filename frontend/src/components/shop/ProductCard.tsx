import type { Product } from "../../services/productService";
import { useNavigate } from "react-router-dom";

import Button from "../Button";
import { colorOf, garmentImage } from "../tryon/types";

interface ProductCardProps {
  product: Product;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onTryOn: (product: Product) => void;
}

// ป้ายเพศตามค่าจริงจาก DB — ยังไม่ระบุ (null) ไม่แสดงป้าย
const genderLabels: Record<string, string> = {
  MALE: "ชาย",
  FEMALE: "หญิง",
  UNISEX: "Unisex",
};

// คีย์ต้องตรงกับค่า category ที่ shop admin บันทึกลง DB
const categoryLabel: Record<string, string> = {
  top: "เสื้อ",
  bottom: "กางเกง",
  dress: "เดรส",
  skirt: "กระโปรง",
  set: "ชุด",
  accessories: "เครื่องประดับ",

};

export default function ProductCard({
  product,
  isFavorite,
  onToggleFavorite,
  onTryOn,
}: ProductCardProps) {
  const navigate = useNavigate();

  // รูปหน้า (FRONT) ของสีแรก — ไม่ใช้ images[0] ตรง ๆ เพราะอาจเป็นรูปด้านข้าง/หลัง
  const imageUrl = garmentImage(product, colorOf(product, {}));
  const genderLabel = product.gender ? genderLabels[product.gender] : undefined;
  const category = categoryLabel[product.category?.toLowerCase() ?? ""];

  return (
    <article
      className="group min-w-0 cursor-pointer"
      onClick={() => navigate(`/product/${product.id}`)}
    >
      <div className="overflow-hidden rounded-[22px] bg-white p-2 shadow-[0_1px_2px_rgba(59,44,37,0.05),0_10px_28px_-18px_rgba(59,44,37,0.3)] ring-1 ring-secondary/[0.07] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_44px_-22px_rgba(168,133,74,0.5)] hover:ring-[#C9A66B]/40">
        {/* Image */}
        <div className="relative aspect-[4/3] overflow-hidden rounded-[16px] bg-gradient-to-br from-[#F6EEE4] to-[#EEDFCF]">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product.name}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-[#947D6D]">
              {category ?? "สินค้า"}
            </div>
          )}

          {/* Gender badge */}
          {genderLabel && (
            <span className="absolute left-2 top-2 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[#503C32] backdrop-blur-sm">
              {genderLabel}
            </span>
          )}

          {/* แถบไล่เงาด้านล่างรูปตอน hover */}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#2A1F1A]/25 to-transparent opacity-0 transition duration-300 group-hover:opacity-100" />

          {/* Favorite */}
          <button
            type="button"
            onClick={(e) => {
              // กันการเด้งไปหน้า ProductDetail ตอนกดหัวใจบนการ์ด
              e.stopPropagation();
              onToggleFavorite(product.id);
            }}
            aria-label="เพิ่มหรือลบรายการโปรด"
            className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-lg shadow-sm backdrop-blur-sm transition hover:scale-110 ${
              isFavorite ? "text-[#C2645A]" : "text-[#49352D]"
            }`}
          >
            {isFavorite ? "♥" : "♡"}
          </button>
        </div>

        {/* Information */}
        <div className="px-1.5 pb-1.5 pt-3">
          {category && imageUrl && (
            <p className="mb-0.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#A8854A]">{category}</p>
          )}
          <p className="truncate text-sm font-semibold text-[#49352D]">
            {product.name}
          </p>

          <p className="mt-1 truncate text-xs text-[#9A8577]">
            {[product.color, product.fit].filter(Boolean).join(" · ")}
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="font-semibold text-[#49352D]">
              {product.price == null || !Number.isFinite(Number(product.price))
                ? "ไม่ระบุราคา"
                : `฿${Number(product.price).toLocaleString("th-TH")}`}
            </span>

            <Button
              variant="primary"
              size="sm"
              className="shrink-0"
              onClick={(e) => {
                // กันการเด้งไปหน้า ProductDetail ตอนกดปุ่มลองใส่
                e.stopPropagation();
                onTryOn(product);
              }}
            >
              ลองใส่
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
