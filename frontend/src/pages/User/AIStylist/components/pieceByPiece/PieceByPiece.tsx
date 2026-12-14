import { useMemo, useState, type Dispatch } from "react";
import { useNavigate } from "react-router-dom";

import Button from "../../../../../components/Button";
import ProductCard from "../../../../../components/shop/ProductCard";
import ShopFilter from "../../../../../components/shop/ShopFilter";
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
import CardSkeletonGrid from "../CardSkeletonGrid";
import { activeClass, focusRingClass, imageBgClass, panelClass } from "../stylistTheme";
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
    <section className="text-left">
      <div className="flex flex-col gap-5 min-[1000px]:flex-row min-[1000px]:items-start">
        {/* ซ้าย: ประเภท + คู่มือทรง (sticky) — ต่ำกว่า 1000px ย้ายขึ้นด้านบน */}
        <aside className="flex w-full flex-col gap-4 min-[1000px]:sticky min-[1000px]:top-24 min-[1000px]:w-[270px] min-[1000px]:shrink-0">
          <section className={`p-3 min-[1000px]:p-4 ${panelClass}`}>
            <h3 className="mb-2 hidden text-sm font-semibold text-secondary min-[1000px]:block">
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
                      className={`flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-full px-4 py-2 text-sm transition min-[1000px]:rounded-xl min-[1000px]:px-3 ${focusRingClass} ${
                        active
                          ? activeClass
                          : "bg-primary/50 text-secondary/75 hover:bg-primary hover:text-secondary min-[1000px]:bg-transparent"
                      }`}
                    >
                      <span>{label}</span>
                      <span
                        className={`text-xs ${active ? "text-[#E3C891]" : "text-[#8A7F72]"}`}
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
          <div className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${panelClass}`}>
            <p className="text-sm text-[#8A7F72]">
              พบ{" "}
              <span className="font-semibold text-secondary">
                {showSkeleton ? "…" : items.length}
              </span>{" "}
              ชิ้น
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <ShopFilter
                shops={shops}
                selectedShop={state.shopId}
                onChange={(shopId) => dispatch({ type: "shop", shopId })}
              />
              <select
                aria-label="เรียงลำดับ"
                value={state.sort}
                onChange={(e) => dispatch({ type: "sort", sort: e.target.value as PickerSort })}
                className="h-10 cursor-pointer rounded-full border-0 bg-white px-4 text-sm text-secondary outline-none ring-1 ring-inset ring-secondary/10 transition hover:ring-secondary/25 focus:ring-2 focus:ring-secondary/30"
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
            <CardSkeletonGrid
              count={SKELETON_COUNT}
              gridClassName="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1200px]:grid-cols-3"
              cardClassName="rounded-[22px] bg-white ring-1 ring-secondary/[0.07]"
              barClassName={imageBgClass}
            />
          ) : error ? (
            <div className={`flex flex-col items-center gap-3 px-4 py-10 text-center ${panelClass}`}>
              <p className="text-sm font-semibold text-red-600">{error}</p>
              <Button variant="primary" size="sm" onClick={onRetry}>
                ลองใหม่
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-[24px] border border-dashed border-[#C9A66B]/40 bg-[#FBF7EF] px-4 py-14 text-center">
              <p className="text-base font-semibold text-secondary">ไม่พบสินค้าที่ตรงกับตัวกรอง</p>
              <p className="text-sm text-[#8A7F72]">ลองเปลี่ยนประเภท ร้านค้า หรือโอกาส</p>
              {(state.category !== "all" || state.shopId !== "all") && (
                <Button
                  variant="primary"
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    dispatch({ type: "category", category: "all" });
                    dispatch({ type: "shop", shopId: "all" });
                  }}
                >
                  ดูทั้งหมดจากทุกร้านค้า
                </Button>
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
