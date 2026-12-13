import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

import type { Product } from "../../../services/productService";
import { getProducts } from "../../../services/productService";
import { useFavorites } from "../../../context/useFavorites";
import { useRequireAuth } from "../../../hooks/useRequireAuth";
import type { RootState } from "../../../store/store";
import type { SavedLook } from "../../../store/tryonSlice";
import type { LikedStylistLook } from "../../../store/stylistLikesSlice";
import { useSavedLookActions } from "../../../hooks/useSavedLooks";
import LikedStylistLooks from "../../../components/myoutfit/LikedStylistLooks";

import SavedLooks from "../../../components/tryon/SavedLooks";
import EmptyState from "../../../components/myoutfit/EmptyState";
import Button from "../../../components/Button";

import OutfitSkeleton from "../../../components/myoutfit/OutfitSkeleton";
import SavedOutfits from "../../../components/myoutfit/SavedOutfits";
import TryOnHistory from "../../../components/myoutfit/TryOnHistory";

import { IonIcon } from "@ionic/react";
import { bookmarkOutline, heartOutline, layersOutline, sparklesOutline, timeOutline } from "ionicons/icons";

const TABS = [
  { key: "saved", label: "ที่บันทึกไว้", icon: bookmarkOutline },
  { key: "history", label: "ประวัติการลอง", icon: timeOutline },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const NO_LOOKS: SavedLook[] = [];
const NO_LIKED_LOOKS: LikedStylistLook[] = [];

export default function MyOutfitPage() {
  const [tab, setTab] = useState<TabKey>("saved");
  // แท็บย่อยใน "ที่บันทึกไว้"
  const [savedView, setSavedView] = useState<"products" | "looks" | "stylist">("products");
  const [products, setProducts] = useState<Product[]>([]);
  // แท็บล่าสุดที่โหลดข้อมูลเสร็จแล้ว (null = ยังไม่เคยโหลด)
  const [loadedTab, setLoadedTab] = useState<TabKey | null>(null);

  const { favorites, toggleFavorite } = useFavorites();

  const requireAuth = useRequireAuth();
  const { removeTryOn, unlikeStylist } = useSavedLookActions();
  // ลบลุค/เลิกถูกใจไม่สำเร็จ
  const [lookError, setLookError] = useState<string | null>(null);
  const user = useSelector((state: RootState) => state.user.user);
  const looks =
    useSelector((state: RootState) => (user ? state.tryon.looksByUser[user.id] : undefined)) ?? NO_LOOKS;
  // ลุคที่กดถูกใจจาก AI Stylist — เก็บแยกจากลุคของ Visual Try-On
  const likedStylistLooks =
    useSelector((state: RootState) => (user ? state.stylistLikes.looksByUser[user.id] : undefined)) ??
    NO_LIKED_LOOKS;

  // โหลดข้อมูลของแท็บปัจจุบัน (กัน race condition ด้วย cancelled flag)
  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      try {
        // TODO: แท็บ "ประวัติการลอง" เมื่อมี API แล้ว เปลี่ยนเป็น fetch ตาม tab
        const productData = await getProducts();

        if (!cancelled) {
          setProducts(productData);
          setLoadedTab(tab);
        }
      } catch (error) {
        console.error(error);

        if (!cancelled) {
          setProducts([]);
          setLoadedTab(tab);
        }
      }
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, [tab]);

  // derive: แสดง skeleton ตอนโหลดครั้งแรก หรือตอนสลับไปแท็บที่ยังไม่มีข้อมูลโหลดล่าสุด
  const isLoading = loadedTab === null || loadedTab !== tab;

  const favoriteProducts = useMemo(
    () => products.filter((product) => favorites.includes(product.id)),
    [products, favorites],
  );

  // ทุก action ที่ต้องใช้บัญชี — ถ้ายังไม่ login จะเด้ง LoginModal แทน
  const navigate = useNavigate();

  const handleTryOn = (product: Product) => {
    if (!requireAuth()) return;

    // ไปหน้า Try-On Studio พร้อมเลือกสินค้าชิ้นนี้ไว้ให้
    navigate("/tryon", { state: { productId: product.id } });
  };

  // ใช้ลุคที่บันทึกไว้ → ไปหน้า Try-On แล้วโหลดลุคนั้นให้
  const handleApplyLook = (look: SavedLook) => {
    if (!requireAuth()) return;
    navigate("/tryon", { state: { lookId: look.id } });
  };

  const handleToggleFavorite = (productId: string) => {
    if (!requireAuth()) return;

    toggleFavorite(productId);
  };

  const savedViews = [
    { key: "products", label: "สินค้า", icon: heartOutline, count: favoriteProducts.length },
    { key: "looks", label: "ลุค", icon: layersOutline, count: looks.length },
    { key: "stylist", label: "ลุค AI Stylist", icon: sparklesOutline, count: likedStylistLooks.length },
  ] as const;

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#FAF7F4]">
      {/* แสงฟุ้งตกแต่งพื้นหลัง */}
      <div className="pointer-events-none absolute -left-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#E9DCC4]/60 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 top-1/3 -z-10 h-[32rem] w-[32rem] rounded-full bg-[#F0E2CC]/60 blur-3xl" />

      <div className="mx-auto flex max-w-[1400px] flex-col gap-8 px-5 py-8 md:px-10 lg:px-14 lg:py-12">
        {/* Header */}
        <header className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#4F3D34] via-secondary to-[#2A1F1A] px-6 py-8 text-left text-[#F7F1E6] shadow-[0_30px_60px_-30px_rgba(59,44,37,0.6)] sm:px-10 sm:py-10">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border border-[#C9A66B]/20" />
          <div className="pointer-events-none absolute -right-6 -top-6 h-40 w-40 rounded-full border border-[#C9A66B]/15" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-[#C9A66B]/10 blur-3xl" />

          <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#C9A66B]">My Wardrobe</p>
              <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
                ชุด<span className="font-display font-normal italic text-[#E3C891]">ของฉัน</span>
              </h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#F7F1E6]/70">
                ลุคที่คุณชอบ และทุกครั้งที่ได้ลองเป็นตัวเอง
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {[
                { label: "สินค้าที่ชอบ", value: favorites.length },
                { label: "ลุคที่บันทึก", value: looks.length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl bg-white/5 px-5 py-3 ring-1 ring-inset ring-[#F7F1E6]/10"
                >
                  <p className="font-display text-3xl leading-none text-[#E3C891]">{stat.value}</p>
                  <p className="mt-1 text-xs text-[#F7F1E6]/60">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </header>

        {/* Tabs */}
        <div role="tablist" aria-label="หมวดหมู่ชุดของฉัน" className="flex gap-8 border-b border-secondary/10">
          {TABS.map((t) => {
            const active = tab === t.key;

            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`myoutfit-tab-${t.key}`}
                aria-selected={active}
                aria-controls={`myoutfit-panel-${t.key}`}
                onClick={() => setTab(t.key)}
                className={`relative flex items-center gap-2 pb-3 text-sm font-semibold transition-colors focus:outline-none focus-visible:text-secondary ${
                  active ? "text-secondary" : "text-secondary/50 hover:text-secondary"
                }`}
              >
                <IonIcon icon={t.icon} className={`text-base ${active ? "text-[#A8854A]" : ""}`} />
                {t.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-px h-[3px] rounded-t-full bg-gradient-to-r from-[#C9A66B] to-[#A8854A]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <section
          role="tabpanel"
          id={`myoutfit-panel-${tab}`}
          aria-labelledby={`myoutfit-tab-${tab}`}
          aria-busy={isLoading}
        >
          {isLoading ? (
            <OutfitSkeleton />
          ) : tab === "saved" ? (
            <div className="flex flex-col gap-6">
              <div
                role="tablist"
                aria-label="ประเภทที่บันทึกไว้"
                className="inline-flex w-fit gap-1 rounded-full bg-white/80 p-1 shadow-[0_8px_24px_-14px_rgba(59,44,37,0.3)] ring-1 ring-inset ring-secondary/[0.07]"
              >
                {savedViews.map((v) => {
                  const active = savedView === v.key;
                  return (
                    <button
                      key={v.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSavedView(v.key)}
                      className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition ${
                        active
                          ? "bg-gradient-to-b from-[#4F3D34] to-secondary text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.18)]"
                          : "text-secondary/60 hover:text-secondary"
                      }`}
                    >
                      <IonIcon icon={v.icon} className={active ? "text-[#E3C891]" : ""} />
                      {v.label}
                      <span
                        className={`min-w-5 rounded-full px-1.5 text-[11px] leading-5 ${
                          active ? "bg-white/15 text-[#F7F1E6]" : "bg-secondary/5 text-secondary/60"
                        }`}
                      >
                        {v.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {lookError && savedView !== "products" && (
                <p role="alert" className="text-sm font-semibold text-red-600">
                  {lookError}
                </p>
              )}

              {savedView === "products" ? (
                <SavedOutfits
                  products={favoriteProducts}
                  favorites={favorites}
                  onToggleFavorite={handleToggleFavorite}
                  onTryOn={handleTryOn}
                />
              ) : !user ? (
                <EmptyState
                  icon={savedView === "stylist" ? sparklesOutline : layersOutline}
                  title={savedView === "stylist" ? "เข้าสู่ระบบเพื่อดูลุคที่ถูกใจ" : "เข้าสู่ระบบเพื่อดูลุคที่บันทึกไว้"}
                  action={
                    <Button variant="primary" size="md" onClick={() => requireAuth()}>
                      เข้าสู่ระบบ
                    </Button>
                  }
                />
              ) : savedView === "stylist" ? (
                <LikedStylistLooks
                  looks={likedStylistLooks}
                  products={products}
                  onUnlike={(look) =>
                    unlikeStylist(user.id, look).catch(() => setLookError("เลิกถูกใจไม่สำเร็จ กรุณาลองใหม่"))
                  }
                  onTryOn={(productIds) => navigate("/tryon", { state: { productIds } })}
                />
              ) : looks.length === 0 ? (
                <EmptyState
                  icon={layersOutline}
                  title="ยังไม่มีลุคที่บันทึกไว้"
                  desc="ลุคที่คุณกด “บันทึกเป็นลุค/ชุด” จะมาอยู่ที่นี่"
                />
              ) : (
                <SavedLooks
                  bare
                  looks={looks}
                  products={products}
                  onApply={handleApplyLook}
                  onRemove={(look) =>
                    removeTryOn(user.id, look).catch(() => setLookError("ลบลุคไม่สำเร็จ กรุณาลองใหม่"))
                  }
                />
              )}
            </div>
          ) : (
            <TryOnHistory />
          )}
        </section>
      </div>
    </main>
  );
}
