import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../store/store";
import { setSelectedShop as setSelectedShopAction } from "../../../store/uiSlice";

import type { Shop } from "../../../services/shopService";
import type { Product } from "../../../services/productService";

import { getShops } from "../../../services/shopService";
import { getProducts } from "../../../services/productService";

import ProductGrid from "../../../components/shop/ProductGrid";
import ShopFilter from "../../../components/shop/ShopFilter";

import { useFavorites } from "../../../context/useFavorites";
import { useRequireAuth } from "../../../hooks/useRequireAuth";

import { useNavigate } from "react-router-dom";
import { IonIcon } from "@ionic/react";
import {
  chevronDownOutline,
  closeCircleOutline,
  heartOutline,
  searchOutline,
  alertCircleOutline,
  arrowForwardOutline,
  layersOutline,
  sparklesOutline,
  bodyOutline,
  swapVerticalOutline,
  cameraOutline,
} from "ionicons/icons";
import HeroBannerCarousel from "../../../components/shop/HeroBannerCarousel";
import ImageSearchModal from "../../../components/shop/ImageSearchModal";
import { searchByImage, type ImageSearchResult } from "../../../services/stylistService";
import { apiErrorMessage, apiRetryAfter } from "../../../services/api";

import Button from "../../../components/Button";

// แปล label ภาษาไทยของ category — ค่าที่ไม่อยู่ในลิสต์จะแสดงค่าดิบจาก DB
const categoryLabels: Record<string, string> = {
  top: "เสื้อ",
  bottom: "กางเกง",
  dress: "เดรส",
  skirt: "กระโปรง",
  set: "ชุด",
  accessories: "เครื่องประดับ",

};

const categoryLabel = (value: string) => categoryLabels[value] ?? value;

// ลำดับที่อยากให้ chip แสดง (หมวดที่ไม่รู้จักจะต่อท้ายตามตัวอักษร)
const CATEGORY_ORDER = ["top", "bottom", "dress", "skirt", "set", "accessories"];

// ปรับค่าหมวดหมู่ที่เก็บใน DB ให้เทียบกันได้ เช่น "accessory" = "accessories"
const normalizeCategory = (category?: string) => {
  const value = category?.trim().toLowerCase() ?? "";
  return value === "accessory" ? "accessories" : value;
};

// ค่า value ต้องตรงกับ enum Gender ใน Prisma schema (MALE / FEMALE — ไม่มี unisex แล้ว)
const genders = [
  { value: "all", label: "ทั้งหมด" },
  { value: "MALE", label: "ชาย" },
  { value: "FEMALE", label: "หญิง" },
];

// สไตล์ชิปตัวกรอง — โทนเดียวกับ Button (primary / outline)
const chipBase =
  "h-9 shrink-0 rounded-full px-4 text-sm transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30";
const chipActive =
  "bg-gradient-to-b from-[#4F3D34] to-secondary font-medium text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.18),inset_0_1px_0_rgba(255,255,255,0.14)]";
const chipIdle =
  "bg-white text-secondary/70 ring-1 ring-inset ring-secondary/10 hover:text-secondary hover:ring-secondary/25";
// ฟีเจอร์ AI ที่โปรโมตใต้แบนเนอร์
const FEATURES = [
  {
    icon: layersOutline,
    title: "ลองหลายชิ้นในครั้งเดียว",
    desc: "มิกซ์เสื้อ กางเกง เดรส และเครื่องประดับ แล้วให้ AI สร้างภาพสวมใส่",
    cta: "เข้า Try-On Studio",
    path: "/tryon",
  },
  {
    icon: sparklesOutline,
    title: "AI Stylist จัดลุคให้",
    desc: "ให้ AI จับคู่ลุคจากสินค้าในร้านที่เข้ากับสไตล์ของคุณ",
    cta: "ให้ AI จัดลุค",
    path: "/ai",
  },
  {
    icon: bodyOutline,
    title: "วิเคราะห์รูปร่าง",
    desc: "อัปโหลดรูปของคุณ เพื่อรับคำแนะนำทรงที่เหมาะกับรูปร่าง",
    cta: "เริ่มวิเคราะห์",
    path: "/pages/profile/BodyPage",
  },
];

const selectClass =
  "h-10 w-full cursor-pointer appearance-none rounded-full border-0 bg-white pl-10 pr-9 text-sm text-secondary outline-none ring-1 ring-inset ring-secondary/10 transition hover:ring-secondary/25 focus:ring-2 focus:ring-secondary/30";

export default function ShopPage() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // ร้านที่เลือกเก็บใน redux — หน้า AI Stylist จับคู่ลุคจากร้านเดียวกัน ("all" = ทุกร้าน)
  const dispatch = useDispatch();
  const selectedShop = useSelector((state: RootState) => state.ui.selectedShopId);
  const setSelectedShop = useCallback(
    (shopId: string) => dispatch(setSelectedShopAction(shopId)),
    [dispatch],
  );
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedGender, setSelectedGender] = useState("all");

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("recommended");

  // ค้นหาด้วยรูป: กล่องอัปโหลด + รูปที่ได้รับ (รูปแรกใช้ค้นหา ที่เหลือเก็บไว้)
  const [imageSearchOpen, setImageSearchOpen] = useState(false);
  const [imageSearchFiles, setImageSearchFiles] = useState<File[]>([]);
  const [imageSearching, setImageSearching] = useState(false);
  const [imageSearchError, setImageSearchError] = useState("");
  // ผลค้นหา — id สินค้าเรียงจากเหมือนรูปที่สุด (null = ยังไม่ได้ค้นหา / ล้างแล้ว)
  const [imageResult, setImageResult] = useState<{
    ids: string[];
    attributes: ImageSearchResult["attributes"];
    reason: ImageSearchResult["reason"];
  } | null>(null);
  const closeImageSearch = useCallback(() => setImageSearchOpen(false), []);

  const { favorites, toggleFavorite } = useFavorites();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // ใช้เป็น trigger โหลดข้อมูลใหม่ตอนกด "ลองใหม่" หลังเกิด error
  const [reloadKey, setReloadKey] = useState(0);

  const navigate = useNavigate();

  const requireAuth = useRequireAuth();

  // ค้นหาด้วยรูปเรียก AI → ต้อง login ก่อน
  const openImageSearch = () => {
    if (!requireAuth()) return;
    setImageSearchOpen(true);
  };

  const handleImageSearchSelect = useCallback(
    async (files: File[]) => {
      setImageSearchFiles(files);
      setImageSearchOpen(false);
      setImageSearchError("");
      setImageResult(null);
      setImageSearching(true);
      try {
        const result = await searchByImage(files[0], {
          brandId: selectedShop === "all" ? null : selectedShop,
        });
        setImageResult({ ids: result.product_ids, attributes: result.attributes, reason: result.reason });
      } catch (err) {
        // 429 (โควตาของตัวเอง / ระบบมีผู้ใช้งานมาก) → ใช้ข้อความจาก backend ที่บอกเวลารอแล้ว
        const wait = apiRetryAfter(err);
        setImageSearchError(
          apiErrorMessage(
            err,
            wait !== null
              ? `ค้นหาด้วยรูปบ่อยเกินไป กรุณารออีก ${wait} วินาที`
              : "ค้นหาด้วยรูปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
          ),
        );
      } finally {
        setImageSearching(false);
      }
    },
    [selectedShop],
  );

  const clearImageSearch = () => {
    setImageSearchFiles([]);
    setImageResult(null);
    setImageSearchError("");
  };

  // ระหว่างแสดงผลค้นหาด้วยรูป → แสดงเฉพาะสินค้าที่ได้ ตามลำดับความเหมือน
  const imageResultProducts = useMemo(() => {
    if (!imageResult) return null;
    const byId = new Map(products.map((product) => [product.id, product]));
    return imageResult.ids
      .map((id) => byId.get(id))
      .filter((product): product is Product => product !== undefined);
  }, [imageResult, products]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        setError("");

        const [shopData, productData] = await Promise.all([
          getShops(),
          getProducts(),
        ]);

        setShops(shopData);
        setProducts(productData);
      } catch (err) {
        console.error(err);
        setError("ไม่สามารถโหลดข้อมูลสินค้าได้");
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [reloadKey]);

  // ร้านที่จำไว้ไม่มีแล้ว (ถูกระงับ/ไม่มีสินค้า) → กลับไปดูทุกร้าน
  useEffect(() => {
    if (isLoading || error || selectedShop === "all") return;
    if (!shops.some((shop) => shop.id === selectedShop)) setSelectedShop("all");
  }, [isLoading, error, shops, selectedShop, setSelectedShop]);

  // Filter + Search
  const filteredProducts = useMemo(() => {
    let result = products.filter((product) => {
      const matchShop =
        selectedShop === "all" || product.brand_id === selectedShop;

      const matchCategory =
        selectedCategory === "all" ||
        normalizeCategory(product.category) === selectedCategory;

      // UNISEX แสดงทั้งตอนเลือกชายและหญิง; ยังไม่ระบุเพศ (null) แสดงเฉพาะ "ทั้งหมด"
      const matchGender =
        selectedGender === "all" ||
        product.gender === selectedGender ||
        product.gender === "UNISEX";

      const keyword = search.trim().toLowerCase();

      // shop_name/description อาจไม่มีใน response ของ backend → กันไม่ให้ค้นหาแล้วหน้าพัง
      const matchSearch =
        !keyword ||
        product.name?.toLowerCase().includes(keyword) ||
        product.shop_name?.toLowerCase().includes(keyword) ||
        product.description?.toLowerCase().includes(keyword);

      return matchShop && matchCategory && matchGender && matchSearch;
    });

    if (sortBy === "price-low") {
      result = [...result].sort((a, b) => a.price - b.price);
    } else if (sortBy === "price-high") {
      result = [...result].sort((a, b) => b.price - a.price);
    } else if (sortBy === "name") {
      result = [...result].sort((a, b) => a.name.localeCompare(b.name, "th"));
    }

    return result;
  }, [
    products,
    selectedShop,
    selectedCategory,
    selectedGender,
    search,
    sortBy,
  ]);

  const imageSearchActive = imageSearchFiles.length > 0;
  const shownProducts = imageResultProducts ?? filteredProducts;

  // รายการหมวดสินค้าที่มีจริงใน DB (ดึงจากสินค้าที่ backend ส่งมา) — หมวดไหนมีสินค้าจะโผล่เป็น chip อัตโนมัติ
  const availableCategories = useMemo(() => {
    const values = Array.from(
      new Set(products.map((product) => normalizeCategory(product.category)))
    );

    const known = CATEGORY_ORDER.filter((value) => values.includes(value));
    const extra = values
      .filter((value) => !CATEGORY_ORDER.includes(value))
      .sort();

    return ["all", ...known, ...extra];
  }, [products]);

  // ชิปตัวกรองที่กำลังเลือกอยู่ (แสดงเหนือรายการสินค้า กดเพื่อเอาออกทีละอัน)
  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];

    if (selectedCategory !== "all") {
      chips.push({
        key: "category",
        label: categoryLabel(selectedCategory),
        onRemove: () => setSelectedCategory("all"),
      });
    }

    if (selectedGender !== "all") {
      chips.push({
        key: "gender",
        label:
          genders.find((g) => g.value === selectedGender)?.label ??
          selectedGender,
        onRemove: () => setSelectedGender("all"),
      });
    }

    if (selectedShop !== "all") {
      chips.push({
        key: "shop",
        label: shops.find((s) => s.id === selectedShop)?.brand_name ?? "ร้านค้า",
        onRemove: () => setSelectedShop("all"),
      });
    }

    if (search.trim()) {
      chips.push({
        key: "search",
        label: `“${search.trim()}”`,
        onRemove: () => setSearch(""),
      });
    }

    return chips;
  }, [selectedCategory, selectedGender, selectedShop, search, shops, setSelectedShop]);

  const hasActiveFilters =
    selectedShop !== "all" ||
    selectedCategory !== "all" ||
    selectedGender !== "all" ||
    search.trim() !== "";

  const clearFilters = () => {
    setSelectedShop("all");
    setSelectedCategory("all");
    setSelectedGender("all");
    setSearch("");
  };

  const handleRetry = () => {
    setError("");
    setReloadKey((key) => key + 1);
  };

  // ทุก action ที่ต้องใช้บัญชี — ถ้ายังไม่ login จะเด้ง LoginModal แทน
  const handleTryOn = (product: Product) => {
    if (!requireAuth()) return;

    // ไปหน้า Try-On Studio พร้อมเลือกสินค้าชิ้นนี้ไว้ให้
    navigate("/tryon", { state: { productId: product.id } });
  };

  const handleToggleFavorite = (productId: string) => {
    if (!requireAuth()) return;

    toggleFavorite(productId);
  };

  if (isLoading) {
    return (
      <main className="min-h-screen bg-[#FAF7F4]">
        <div className="mx-auto max-w-[1400px] px-5 py-7 md:px-10 lg:px-14">
          {/* Skeleton: แบนเนอร์ */}
          <div className="mb-8 h-[300px] animate-pulse rounded-2xl bg-primary md:h-[360px]" />

          {/* Skeleton: ช่องค้นหา */}
          <div className="mb-6 h-12 animate-pulse rounded-full bg-primary" />

          {/* Skeleton: การ์ดฟิลเตอร์ */}
          <div className="mb-6 h-36 animate-pulse rounded-2xl bg-primary" />

          {/* Skeleton: การ์ดสินค้า */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="aspect-[4/3] rounded-2xl bg-primary" />
                <div className="mt-3 h-4 w-3/4 rounded bg-primary" />
                <div className="mt-2 h-4 w-1/2 rounded bg-primary" />
              </div>
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#FAF7F4]">
        <div className="mx-auto flex min-h-[70vh] max-w-[1400px] items-center justify-center px-5">
          <div className="w-full max-w-sm rounded-2xl border border-secondary/20 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-primary text-secondary">
              <IonIcon
                icon={alertCircleOutline}
                className="block h-7 w-7 leading-none"
              />
            </div>

            <h2 className="mb-2 text-lg font-semibold text-secondary">
              โหลดข้อมูลไม่สำเร็จ
            </h2>

            <p className="mb-6 text-sm text-secondary/60">
              {error} กรุณาลองใหม่อีกครั้ง
            </p>

            <Button
              variant="primary"
              size="md"
              onClick={handleRetry}
            >
              ลองใหม่
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#FAF7F4]">
      {/* แสงฟุ้งตกแต่งพื้นหลัง */}
      <div className="pointer-events-none absolute -left-40 top-[420px] -z-10 h-[30rem] w-[30rem] rounded-full bg-[#E9DCC4]/50 blur-3xl" />
      <div className="pointer-events-none absolute -right-40 top-[900px] -z-10 h-[34rem] w-[34rem] rounded-full bg-[#F0E2CC]/60 blur-3xl" />

      <div className="mx-auto max-w-[1400px] px-5 py-7 md:px-10 lg:px-14">
        <HeroBannerCarousel />

        {/* ฟีเจอร์ AI */}
        <section aria-label="ฟีเจอร์ AI" className="mb-10 grid gap-4 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <button
              key={f.path}
              type="button"
              onClick={() => navigate(f.path)}
              className="group relative flex items-start gap-4 overflow-hidden rounded-[24px] bg-white/85 p-5 text-left shadow-[0_1px_2px_rgba(59,44,37,0.05),0_12px_32px_-18px_rgba(59,44,37,0.25)] ring-1 ring-secondary/[0.06] backdrop-blur transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-22px_rgba(168,133,74,0.5)] hover:ring-[#C9A66B]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]"
            >
              <span className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full border border-[#C9A66B]/15 transition group-hover:border-[#C9A66B]/35" />
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FBF7EF] to-[#F0E2CC] text-secondary ring-1 ring-inset ring-[#C9A66B]/30 transition group-hover:from-[#C9A66B] group-hover:to-[#A8854A] group-hover:text-white">
                <IonIcon icon={f.icon} className="text-2xl" />
              </span>
              <span className="min-w-0">
                <span className="font-display text-sm italic text-[#A8854A]">0{i + 1}</span>
                <span className="block text-base font-semibold text-secondary">{f.title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-secondary/60">{f.desc}</span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#7A5C2E]">
                  {f.cta}
                  <IonIcon icon={arrowForwardOutline} className="transition-transform duration-300 group-hover:translate-x-1" />
                </span>
              </span>
            </button>
          ))}
        </section>

        {/* Search toolbar */}
        <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="group relative min-w-0 flex-1">
            <IonIcon
              icon={searchOutline}
              className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-lg text-secondary/40 transition-colors group-focus-within:text-secondary"
            />

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อสินค้า สไตล์ หรือสิ่งที่ชอบ"
              className="h-12 w-full rounded-full border-0 bg-white pl-12 pr-20 text-sm text-secondary shadow-[0_1px_2px_rgba(59,44,37,0.06),0_8px_24px_-12px_rgba(59,44,37,0.18)] outline-none ring-1 ring-inset ring-secondary/10 transition placeholder:text-secondary/40 hover:ring-secondary/20 focus:ring-2 focus:ring-secondary/30"
            />

            {search && (
              <button
                type="button"
                aria-label="ล้างคำค้นหา"
                onClick={() => setSearch("")}
                className="absolute right-12 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-secondary/50 transition hover:bg-primary hover:text-secondary"
              >
                <IonIcon icon={closeCircleOutline} />
              </button>
            )}

            {/* ไอคอนกล้อง → เปิดกล่องค้นหาด้วยรูป (ไม่เปลี่ยนหน้า) */}
            <button
              type="button"
              aria-label="ค้นหาด้วยรูป"
              onClick={openImageSearch}
              className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-lg text-secondary/50 transition hover:bg-primary hover:text-secondary"
            >
              <IonIcon icon={cameraOutline} />
            </button>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-3">
            <Button
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => navigate("/my-outfit")}
            >
              <IonIcon icon={heartOutline} className="text-lg" />
              รายการโปรด
              <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1.5 text-[11px] font-semibold leading-none text-[#F7F1E6]">
                {favorites.length}
              </span>
            </Button>
          </div>
        </section>

        {/* สถานะค้นหาด้วยรูป: กำลังค้นหา / ลักษณะที่ AI อ่านได้ / error + ปุ่มล้าง */}
        {imageSearchActive && (
          <div className="-mt-3 mb-6 flex flex-wrap items-center gap-2 text-sm text-secondary/70">
            {imageSearching ? (
              <span>กำลังค้นหาสินค้าที่ใกล้เคียงรูป “{imageSearchFiles[0].name}”…</span>
            ) : imageSearchError ? (
              <span className="text-[#C2645A]">{imageSearchError}</span>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                ผลค้นหาจากรูป
                {imageResult?.attributes && (
                  <>
                    {imageResult.attributes.category !== "unknown" && (
                      <>: {categoryLabel(imageResult.attributes.category)}</>
                    )}
                    {imageResult.attributes.colors.map((hex) => (
                      <span
                        key={hex}
                        aria-label={`สี ${hex}`}
                        className="inline-block h-3.5 w-3.5 rounded-full ring-1 ring-secondary/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    {imageResult.attributes.keywords.slice(0, 3).map((word) => (
                      <span key={word}>· {word}</span>
                    ))}
                  </>
                )}
              </span>
            )}
            {!imageSearching && (
              <button
                type="button"
                onClick={clearImageSearch}
                className="underline decoration-1 underline-offset-2 hover:text-secondary"
              >
                ล้าง
              </button>
            )}
          </div>
        )}

        <ImageSearchModal
          open={imageSearchOpen}
          onClose={closeImageSearch}
          onSelect={handleImageSearchSelect}
        />

        {/* Filter card */}
        <section className="mb-8 rounded-[28px] bg-white/80 p-4 shadow-[0_1px_2px_rgba(59,44,37,0.05),0_12px_32px_-16px_rgba(59,44,37,0.22)] ring-1 ring-secondary/[0.07] backdrop-blur md:p-6">
          <p className="mb-3 text-xs font-medium text-secondary/50">หมวดหมู่</p>
          {/* Category chips — เลื่อนแนวนอนได้บนมือถือ */}
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-x-visible">
            {availableCategories.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setSelectedCategory(value)}
                aria-pressed={selectedCategory === value}
                className={`${chipBase} ${selectedCategory === value ? chipActive : chipIdle}`}
              >
                {value === "all" ? "ทั้งหมด" : categoryLabel(value)}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-4 border-t border-secondary/[0.08] pt-5 lg:flex-row lg:items-center lg:justify-between">
            {/* Gender — segmented control */}
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-secondary/50">เพศ</span>

              <div
                role="group"
                aria-label="กรองตามเพศ"
                className="inline-flex rounded-full bg-primary/70 p-1 ring-1 ring-inset ring-secondary/[0.06]"
              >

              {genders.map((gender) => (
                <button
                  key={gender.value}
                  type="button"
                  onClick={() => setSelectedGender(gender.value)}
                  aria-pressed={selectedGender === gender.value}
                  className={`h-8 rounded-full px-5 text-sm transition-all duration-200 ${selectedGender === gender.value
                    ? "bg-white font-medium text-secondary shadow-[0_1px_3px_rgba(59,44,37,0.15)]"
                    : "text-secondary/60 hover:text-secondary"
                    }`}
                >
                  {gender.label}
                </button>
              ))}
              </div>
            </div>

            {/* Shop + Sort */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <ShopFilter
                shops={shops}
                selectedShop={selectedShop}
                onChange={setSelectedShop}
              />

              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="เรียงสินค้าตาม"
                  className={`${selectClass} sm:w-44`}
                >
                  <option value="recommended">แนะนำ</option>
                  <option value="price-low">ราคาต่ำไปสูง</option>
                  <option value="price-high">ราคาสูงไปต่ำ</option>
                  <option value="name">ชื่อสินค้า</option>
                </select>

                <IonIcon
                  icon={swapVerticalOutline}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-secondary/50"
                />
                <IonIcon
                  icon={chevronDownOutline}
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-secondary/50"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Heading */}
        <section className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#A8854A]">The Collection</p>
            <h2 className="mt-2 text-2xl font-semibold text-secondary md:text-3xl">
              เลือกชิ้นที่ใช่ <span className="font-display font-normal italic text-[#A8854A]">แล้วลองเลย</span>
            </h2>
          </div>

          <p className="flex items-center gap-2 text-sm text-secondary/60">
            <span className="h-px w-8 bg-[#C9A66B]/50" />
            พบสินค้า <span className="font-semibold text-secondary">{shownProducts.length}</span> รายการ
          </p>
        </section>

        {/* Active filter chips */}
        {activeFilterChips.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-secondary/60">
              ตัวกรองที่เลือก:
            </span>

            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCC3B3] bg-white px-3 py-1.5 text-xs text-secondary transition hover:border-[#C2645A] hover:text-[#C2645A]"
              >
                {chip.label}
                <IonIcon icon={closeCircleOutline} className="text-sm" />
              </button>
            ))}

            <Button
              variant="ghost"
              size="sm"
              className="ml-1"
              onClick={clearFilters}
            >
              ล้างทั้งหมด
            </Button>
          </div>
        )}

        {/* Product Cards — ระหว่างค้นหาด้วยรูปแสดงการ์ดโหลด */}
        {imageSearching ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="animate-pulse" data-testid="image-search-skeleton">
                <div className="aspect-[4/3] rounded-2xl bg-primary" />
                <div className="mt-3 h-4 w-3/4 rounded bg-primary" />
                <div className="mt-2 h-4 w-1/2 rounded bg-primary" />
              </div>
            ))}
          </div>
        ) : (
          <ProductGrid
            products={shownProducts}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onTryOn={handleTryOn}
          />
        )}

        {imageResultProducts && !imageSearching && imageResultProducts.length === 0 && (
          <div className="rounded-[28px] border border-dashed border-[#C9A66B]/40 bg-white/70 py-16 text-center">
            <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-primary text-secondary">
              <IonIcon icon={searchOutline} className="block h-8 w-8 leading-none" />
            </div>
            <p className="text-base font-semibold text-secondary">ไม่พบสินค้าดังกล่าว</p>
            <p className="mt-1 text-sm text-secondary/60">
              {imageResult?.reason === "NOT_CLOTHING"
                ? "รูปนี้ไม่พบเสื้อผ้า ลองใช้รูปที่เห็นชุดชัดๆ"
                : "ยังไม่มีสินค้าในร้านที่คล้ายรูปนี้"}
            </p>
            <Button variant="primary" size="md" className="mt-5" onClick={clearImageSearch}>
              ดูสินค้าทั้งหมด
            </Button>
          </div>
        )}

        {!imageResultProducts && !imageSearching && filteredProducts.length === 0 && (
          <div className="rounded-[28px] border border-dashed border-[#C9A66B]/40 bg-white/70 py-16 text-center">
            <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-primary text-secondary">
              <IonIcon icon={searchOutline} className="block h-8 w-8 leading-none" />
            </div>

            <p className="text-base font-semibold text-secondary">
              ไม่พบสินค้าที่ตรงกับตัวกรอง
            </p>

            <p className="mt-1 text-sm text-secondary/60">
              ลองเปลี่ยนคำค้นหา หรือล้างตัวกรองทั้งหมดเพื่อดูสินค้าทุกชิ้น
            </p>

            {hasActiveFilters && (
              <Button
                variant="primary"
                size="md"
                className="mt-5"
                onClick={clearFilters}
              >
                ล้างตัวกรองทั้งหมด
              </Button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
