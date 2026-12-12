import { useMemo, useState, type Dispatch } from "react";
import { useNavigate } from "react-router-dom";

import ProductCard from "../../../../../components/shop/ProductCard";
import { useFavorites } from "../../../../../context/useFavorites";
import { useRequireAuth } from "../../../../../hooks/useRequireAuth";
import type { Product } from "../../../../../services/productService";
import type { Shop } from "../../../../../services/shopService";
import type { StylistProduct } from "../../../../../services/stylistService";
import {
  PICKER_CATEGORIES,
  PICKER_SORTS,
  applyPicker,
  zoneOf,
  type BodyZone,
  type PickerAction,
  type PickerSort,
  type StylistPickerState,
} from "./pickerLogic";
import StyleGuideCard from "./StyleGuideCard";
import { getStyleGuide } from "./styleGuide";

type PieceByPieceProps = {
  state: StylistPickerState;
  dispatch: Dispatch<PickerAction>;
  /** null = ยังไม่โหลด */
  products: StylistProduct[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** ผลจาก fetchShops() */
  shops: Shop[];
  bodyType: string;
  bust: number | string | null;
  waist: number | string | null;
  hip: number | string | null;
  /** เรียกก่อนออกจากหน้า (กดการ์ด/ลองใส่) — เก็บ state ไว้ให้กดย้อนกลับแล้วอยู่ที่เดิม */
  onBeforeLeave: () => void;
};

const SKELETON_COUNT = 6;

/** โหมด "เลือกทีละชิ้น" — สินค้าจริงตามโอกาส กรองหมวด/ร้าน/เรียง และคู่มือทรงของผู้ใช้ */
export default function PieceByPiece({
  state,
  dispatch,
  products,
  loading,
  error,
  onRetry,
  shops,
  bodyType,
  bust,
  waist,
  hip,
  onBeforeLeave,
}: PieceByPieceProps) {
  const navigate = useNavigate();
  const requireAuth = useRequireAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [activeZone, setActiveZone] = useState<BodyZone | null>(null);

  const guide = getStyleGuide(bodyType);
  const { counts, items } = useMemo(
    () => applyPicker(products ?? [], state, guide),
    [products, state, guide],
  );

  const handleTryOn = (product: Product) => {
    if (!requireAuth()) return;
    onBeforeLeave();
    navigate("/tryon", { state: { productId: product.id } });
  };

  const handleToggleFavorite = (productId: string) => {
    if (!requireAuth()) return;
    toggleFavorite(productId);
  };

  const showSkeleton = loading || (!products && !error);

  return (
    <section className="rounded-[20px] bg-[#F1E7DC] p-4 md:p-6">
      <div className="flex flex-col gap-5 min-[1000px]:flex-row min-[1000px]:items-start">
        {/* ซ้าย: ประเภท + คู่มือทรง (sticky) — ต่ำกว่า 1000px ย้ายขึ้นด้านบน */}
        <aside className="flex w-full flex-col gap-4 min-[1000px]:sticky min-[1000px]:top-24 min-[1000px]:w-[270px] min-[1000px]:shrink-0">
          <section className="rounded-[20px] border border-[#E8D6C5] bg-[#FCF8F3] p-3 shadow-sm shadow-[#241C16]/5 min-[1000px]:p-4">
            <h3 className="mb-2 hidden text-sm font-semibold text-[#241C16] min-[1000px]:block">
              ประเภท
            </h3>
            <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 min-[1000px]:mx-0 min-[1000px]:flex-col min-[1000px]:gap-1 min-[1000px]:overflow-visible min-[1000px]:px-0 min-[1000px]:pb-0">
              {PICKER_CATEGORIES.map(({ key, label }) => {
                const active = state.category === key;
                return (
                  <li key={key} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => dispatch({ type: "category", category: key })}
                      className={`flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-full border px-4 py-2 text-sm transition min-[1000px]:rounded-xl min-[1000px]:border-transparent min-[1000px]:px-3 ${
                        active
                          ? "border-[#241C16] bg-[#241C16] text-[#FCF8F3]"
                          : "border-[#E8D6C5] bg-[#FCF8F3] text-[#241C16] hover:border-[#E8D6C5] hover:bg-[#F1E7DC]"
                      }`}
                    >
                      <span>{label}</span>
                      <span
                        className={`text-xs ${active ? "text-[#FCF8F3]/80" : "text-[#8A7465]"}`}
                      >
                        {showSkeleton ? "–" : counts[key]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <StyleGuideCard
            guide={guide}
            bodyType={bodyType}
            bust={bust}
            waist={waist}
            hip={hip}
            activeZone={activeZone}
          />
        </aside>

        {/* ขวา: แถบเครื่องมือ + กริดสินค้า */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-[20px] border border-[#E8D6C5] bg-[#FCF8F3] px-4 py-3 shadow-sm shadow-[#241C16]/5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#8A7465]">
              พบ{" "}
              <span className="font-semibold text-[#241C16]">
                {showSkeleton ? "…" : items.length}
              </span>{" "}
              ชิ้น
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="เลือกร้านค้า"
                value={state.shopId}
                onChange={(e) => dispatch({ type: "shop", shopId: e.target.value })}
                className="rounded-full border border-[#E8D6C5] bg-[#FCF8F3] px-4 py-2 text-sm text-[#241C16] outline-none focus:border-[#AE5C35]"
              >
                <option value="all">ทุกร้านค้า</option>
                {shops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.brand_name}
                  </option>
                ))}
              </select>
              <select
                aria-label="เรียงลำดับ"
                value={state.sort}
                onChange={(e) => dispatch({ type: "sort", sort: e.target.value as PickerSort })}
                className="rounded-full border border-[#E8D6C5] bg-[#FCF8F3] px-4 py-2 text-sm text-[#241C16] outline-none focus:border-[#AE5C35]"
              >
                {PICKER_SORTS.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showSkeleton ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1200px]:grid-cols-3">
              {Array.from({ length: SKELETON_COUNT }, (_, i) => (
                <div
                  key={i}
                  className="animate-pulse rounded-[20px] border border-[#E8D6C5] bg-[#FCF8F3] p-2"
                >
                  <div className="aspect-[4/3] rounded-xl bg-[#F1E7DC]" />
                  <div className="flex flex-col gap-2 px-1.5 pb-1.5 pt-3">
                    <div className="h-4 w-32 rounded bg-[#F1E7DC]" />
                    <div className="h-3 w-24 rounded bg-[#F1E7DC]" />
                    <div className="mt-1 flex items-center justify-between">
                      <div className="h-4 w-16 rounded bg-[#F1E7DC]" />
                      <div className="h-7 w-16 rounded-full bg-[#F1E7DC]" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 rounded-[20px] border border-[#E8D6C5] bg-[#FCF8F3] px-4 py-10 text-center">
              <p className="text-sm font-semibold text-[#AE5C35]">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="rounded-full bg-[#241C16] px-5 py-2 text-sm text-[#FCF8F3] transition hover:opacity-90"
              >
                ลองใหม่
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-[20px] border border-dashed border-[#E8D6C5] bg-[#FCF8F3] px-4 py-14 text-center">
              <p className="text-base font-semibold text-[#241C16]">ไม่พบสินค้าที่ตรงกับตัวกรอง</p>
              <p className="text-sm text-[#8A7465]">ลองเปลี่ยนประเภท ร้านค้า หรือโอกาส</p>
              {(state.category !== "all" || state.shopId !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: "category", category: "all" });
                    dispatch({ type: "shop", shopId: "all" });
                  }}
                  className="mt-2 rounded-full bg-[#241C16] px-5 py-2 text-sm text-[#FCF8F3] transition hover:opacity-90"
                >
                  ดูทั้งหมดจากทุกร้านค้า
                </button>
              )}
            </div>
          ) : (
            <div
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1200px]:grid-cols-3"
              // กดการ์ด (ไปหน้าสินค้า) → เก็บ state ก่อน ProductCard พาออกจากหน้า
              onClickCapture={onBeforeLeave}
            >
              {items.map((product) => (
                <div
                  key={product.id}
                  onMouseEnter={() => setActiveZone(zoneOf(product.category))}
                  onMouseLeave={() => setActiveZone(null)}
                >
                  <ProductCard
                    product={product}
                    isFavorite={isFavorite(product.id)}
                    onToggleFavorite={handleToggleFavorite}
                    onTryOn={handleTryOn}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
