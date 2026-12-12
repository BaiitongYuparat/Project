import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import { IonIcon } from "@ionic/react";
import { personOutline, bodyOutline } from "ionicons/icons";

import type { RootState } from "../../../store/store";
import { analyzeBodyType, getBodyType } from "../../../services/bodyTypeService";
import { getBody } from "../../../services/bodyService";
import { setBody } from "../../../store/bodySlice";
import { setBodyType } from "../../../store/bodyTypeSlice";
import Button from "../../../components/Button";
import { useRequireAuth } from "../../../hooks/useRequireAuth";
import {
  fetchShops,
  fetchStylistProducts,
  getStylistLooks,
  type StylistProduct,
} from "../../../services/stylistService";
import type { StylistLook, StylistLooksResult } from "../../../types/stylist";
import DressForm from "./components/DressForm";
import LookCard from "./components/LookCard";
import LookDetailModal from "./components/LookDetailModal";
import LookPagination from "./components/LookPagination";
import { lookKey } from "./components/lookUtils";
import ShopFilter from "../../../components/shop/ShopFilter";
import type { Shop } from "../../../services/shopService";
import PieceByPiece from "./components/pieceByPiece/PieceByPiece";
import {
  pickerReducer,
  type StylistMode,
  type StylistPickerState,
} from "./components/pieceByPiece/pickerLogic";
import { setSelectedShop } from "../../../store/uiSlice";

const BODY_TYPE_LABELS: Record<string, string> = {
  hourglass: "หุ่นนาฬิกาทราย · Hourglass",
  pear: "ทรงลูกแพร · Pear",
  apple: "ทรงแอปเปิ้ล · Apple",
  rectangle: "ทรงสี่เหลี่ยม · Rectangle",
  inverted_triangle: "ทรงสามเหลี่ยมกลับหัว · Inverted Triangle",
  // รูปร่างผู้ชาย (ผลจาก prompt BODY_TYPE_ANALYSIS)
  oval: "ทรงวงรี · Oval",
  trapezoid: "ทรงคางหมู · Trapezoid",
};

const OCCASIONS = ["ทํางาน", "เดท", "งานแต่ง", "เที่ยว"];

// แสดงหน้าละ 6 ลุค — เกินนี้มี page bar ใต้การ์ด
const LOOKS_PER_PAGE = 6;

// เก็บใน history state ตอนกดจาก popup ไปหน้าสินค้า — กดย้อนกลับแล้วเปิด popup ลุคเดิมที่หน้าเดิม
type ReturnState = {
  reopenLook?: StylistLook;
  looksPage?: number;
  occasion?: string;
  /** โหมด "เลือกทีละชิ้น" — กดการ์ดไปหน้าสินค้าแล้วย้อนกลับมา ตัวกรองยังอยู่ที่เดิม */
  picker?: StylistPickerState;
} | null;

const MODES: { key: StylistMode; label: string }[] = [
  { key: "auto", label: "จัดลุคให้เลย" },
  { key: "pick", label: "เลือกทีละชิ้น" },
];

export default function AIStylistPage() {
  const dispatch = useDispatch();
  const body = useSelector((state: RootState) => state.body.body);
  const bodyType = useSelector((state: RootState) => state.bodyType.bodyType);
  const user = useSelector((state: RootState) => state.user.user);

  const requireAuth = useRequireAuth();

  const location = useLocation();
  const returnState = location.state as ReturnState;
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [analyzeLoading, setAnalyzeLoading] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const navigate = useNavigate();
  const [looks, setLooks] = useState<StylistLooksResult | null>(null);
  const [looksLoading, setLooksLoading] = useState(false);
  const [looksError, setLooksError] = useState<string | null>(null);
  const [page, setPage] = useState(returnState?.looksPage ?? 1);
  const [openLook, setOpenLook] = useState<StylistLook | null>(returnState?.reopenLook ?? null);
  // หน้าที่ต้องกลับไปหลังโหลดลุคเสร็จ (กลับมาจากหน้าสินค้า) — ใช้ครั้งเดียว
  const restorePageRef = useRef<number | null>(returnState?.looksPage ?? null);
  const looksSectionRef = useRef<HTMLElement>(null);
  // state ของชิปโอกาส + โหมด + ตัวกรอง "เลือกทีละชิ้น" อยู่ที่เดียว (สลับโหมดแล้วโอกาสไม่รีเซ็ต)
  const initialShop = useSelector((state: RootState) => state.ui.selectedShopId);
  const [picker, dispatchPicker] = useReducer(
    pickerReducer,
    null,
    (): StylistPickerState =>
      returnState?.picker ?? {
        occasion: returnState?.occasion ?? "ทํางาน",
        mode: "auto",
        category: "all",
        shopId: initialShop,
        sort: "fit",
      },
  );
  const selectedOccasion = picker.occasion;

  // สินค้าจริงสำหรับโหมด "เลือกทีละชิ้น" — โหลดครั้งแรกที่เปิดโหมดนี้
  const [pickProducts, setPickProducts] = useState<StylistProduct[] | null>(null);
  const [pickLoading, setPickLoading] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  const loadPickProducts = useCallback(() => {
    setPickLoading(true);
    setPickError(null);
    fetchStylistProducts()
      .then((data) => {
        setPickProducts(data);
        dispatchPicker({ type: "productsLoaded", products: data });
      })
      .catch((err: unknown) => {
        setPickError(
          (isAxiosError(err) && err.response?.data?.message) ||
            "โหลดสินค้าไม่สําเร็จ กรุณาลองใหม่",
        );
      })
      .finally(() => setPickLoading(false));
  }, []);

  const needPickProducts = picker.mode === "pick" && !!user && !!bodyType;
  useEffect(() => {
    if (!needPickProducts || pickProducts || pickError) return;
    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) loadPickProducts();
    });
    return () => {
      ignore = true;
    };
  }, [needPickProducts, pickProducts, pickError, loadPickProducts]);

  const setSelectedOccasion = (occasion: string) =>
    dispatchPicker({ type: "occasion", occasion, products: pickProducts });

  // ก่อนออกจากหน้าในโหมด "เลือกทีละชิ้น" → จด state ไว้ใน history entry นี้
  const savePickerState = () => {
    navigate(location.pathname, {
      replace: true,
      state: { picker } satisfies ReturnState,
    });
  };

  // โหมด "จัดลุคให้เลย" เท่านั้นที่เรียก AI — อยู่โหมดเลือกทีละชิ้นไม่ต้องจัดลุค
  const canLoadLooks = !!bodyType && !!user && picker.mode === "auto";
  const bodyTypeKey = bodyType?.body_type;

  // ร้านที่เลือกไว้ในหน้า home ("all" = ทุกร้าน) — เปลี่ยนจากหน้านี้ได้ด้วย
  const selectedShop = useSelector((state: RootState) => state.ui.selectedShopId);
  const brandId = selectedShop === "all" ? null : selectedShop;
  const [shops, setShops] = useState<Shop[]>([]);

  useEffect(() => {
    fetchShops()
      .then((data) => {
        setShops(data);
        // ร้านที่จำไว้ไม่มีแล้ว → กลับไปดูทุกร้าน
        if (selectedShop !== "all" && !data.some((shop) => shop.id === selectedShop)) {
          dispatch(setSelectedShop("all"));
        }
      })
      .catch((err) => console.error("Load shops failed:", err));
    // โหลดรายชื่อร้านครั้งเดียวตอนเข้าหน้า
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ลุคจาก AI (ไม่จำกัดจำนวน — ตามสินค้าที่จับคู่ได้) — โหลดใหม่เมื่อเปลี่ยนโอกาส/ร้าน/ผลวิเคราะห์รูปร่าง (backend cache ไว้ 30 นาที)
  // สลับโอกาสเร็วๆ — ใช้เฉพาะผลของคำขอล่าสุด ไม่ให้ผลเก่าที่ตอบช้ามาทับ
  const latestRequest = useRef(0);
  const fetchLooks = useCallback(
    (refresh: boolean) => {
      const requestId = ++latestRequest.current;
      const isLatest = () => requestId === latestRequest.current;
      return getStylistLooks(selectedOccasion, { brandId, refresh })
        .then((result) => {
          if (!isLatest()) return;
          setLooks(result);
          setLooksError(null);
          // ผลชุดใหม่ (เปลี่ยนโอกาส/ร้าน/สุ่มใหม่) → กลับไปหน้าแรก
          // ยกเว้นเพิ่งกลับมาจากหน้าสินค้า → อยู่หน้าเดิม (ไม่เกินจำนวนหน้าที่มี)
          const lastPage = Math.max(1, Math.ceil(result.looks.length / LOOKS_PER_PAGE));
          setPage(Math.min(restorePageRef.current ?? 1, lastPage));
          restorePageRef.current = null;
        })
        .catch((err: unknown) => {
          if (!isLatest()) return;
          setLooks(null);
          setLooksError(
            (isAxiosError(err) && err.response?.data?.message) ||
              "โหลดลุคแนะนําไม่สําเร็จ กรุณาลองใหม่",
          );
        })
        .finally(() => {
          if (isLatest()) setLooksLoading(false);
        });
    },
    [selectedOccasion, brandId],
  );

  const loadLooks = (refresh = false) => {
    setLooksLoading(true);
    setLooksError(null);
    fetchLooks(refresh);
  };

  useEffect(() => {
    if (!canLoadLooks) return;
    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) setLooksLoading(true);
    });
    fetchLooks(false);
    return () => {
      ignore = true;
    };
  }, [canLoadLooks, bodyTypeKey, fetchLooks]);

  const handleTryOn = (productIds: string[]) => {
    navigate("/tryon", { state: { productIds } });
  };

  // กดชิ้นใน popup → จด popup/หน้าปัจจุบันไว้ใน history entry นี้ แล้วไปหน้าสินค้า
  // (ปุ่ม "ย้อนกลับ" ในหน้าสินค้าใช้ navigate(-1) จึงกลับมาที่ entry นี้พร้อม state)
  const handleOpenProduct = (productId: string) => {
    if (openLook) {
      navigate(location.pathname, {
        replace: true,
        state: {
          reopenLook: openLook,
          looksPage: page,
          occasion: selectedOccasion,
        } satisfies ReturnState,
      });
    }
    navigate(`/product/${productId}`);
  };

  // ปิด popup เอง → ล้าง state ไม่ให้ refresh หน้าแล้ว popup เด้งขึ้นมาอีก
  // useCallback — popup ผูก Esc/scroll lock กับ onClose ใน useEffect
  const hasReturnState = !!returnState?.reopenLook;
  const handleCloseLook = useCallback(() => {
    setOpenLook(null);
    if (hasReturnState) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [hasReturnState, navigate, location.pathname]);

  const allLooks = looks?.looks ?? [];
  const totalPages = Math.max(1, Math.ceil(allLooks.length / LOOKS_PER_PAGE));
  const pageLooks = allLooks.slice((page - 1) * LOOKS_PER_PAGE, page * LOOKS_PER_PAGE);

  const changePage = (next: number) => {
    setPage(next);
    // เลื่อนกลับขึ้นไปหัวข้อลุค ไม่ให้ค้างอยู่ท้ายหน้า
    looksSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // โหลดข้อมูลสัดส่วนและผลวิเคราะห์ล่าสุดตอนเข้าหน้า — แสดงหน้าจริงเมื่อพร้อม
  // ยังไม่ login: ข้ามการโหลด แสดงหน้าเริ่มต้นได้เลย (กดใช้งานค่อยเด้งให้ login)
  const loadPageData = async () => {
    if (user === null) {
      setPageLoading(false);
      return;
    }

    setPageLoading(true);
    setPageError(null);
    try {
      const body = await getBody();
      dispatch(setBody(body));
      try {
        const bodyType = await getBodyType();
        dispatch(setBodyType(bodyType));
      } catch {
        // ยังไม่มีผลวิเคราะห์ที่บันทึกไว้ — แสดงหน้าเริ่มต้นแทน
        dispatch(setBodyType(null));
      }
    } catch (err: any) {
      setPageError(
        err.response?.data?.message ?? "โหลดข้อมูลไม่สําเร็จ กรุณาลองใหม่",
      );
    } finally {
      setPageLoading(false);
    }
  };

  useEffect(() => {
    loadPageData();
  }, []);

  const handleAnalyze = async () => {
    if (!requireAuth()) return;

    setAnalyzeLoading(true);
    setAnalyzeError(null);
    try {
      const result = await analyzeBodyType();
      dispatch(setBodyType(result));
    } catch (err: any) {
      setAnalyzeError(
        err.response?.data?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่",
      );
    } finally {
      setAnalyzeLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-[1400px] px-5 py-7 md:px-10 lg:px-14 flex flex-col gap-6">
        {/* Body Type Card */}
        {pageLoading || pageError ? (
          <section className="relative overflow-hidden rounded-2xl border border-[#DCC3B3] bg-primary p-6 md:px-8 md:py-7 min-h-[240px] flex flex-col justify-center">
            {pageLoading ? (
              <div className="relative z-10 flex flex-col gap-4 animate-pulse">
                <div className="h-7 w-52 rounded-full bg-white/50" />
                <div className="h-10 w-72 rounded-lg bg-white/50" />
                <div className="h-4 w-64 rounded bg-white/50" />
                <div className="h-4 w-56 rounded bg-white/50" />
                <div className="h-4 w-80 rounded bg-white/50" />
                <div className="h-9 w-36 rounded-full bg-white/50" />
              </div>
            ) : (
              <div className="relative z-10 flex flex-col gap-3">
                <p className="text-sm font-semibold text-[#49352D]">
                  {pageError}
                </p>
                <div className="w-fit">
                  <Button variant="secondary" size="sm" onClick={loadPageData}>
                    ลองใหม่
                  </Button>
                </div>
              </div>
            )}
          </section>
        ) : (
        <section className="relative overflow-hidden rounded-2xl border border-[#DCC3B3] bg-primary p-6 md:px-8 md:py-7">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/30 blur-2xl" />
          <div className="absolute -bottom-24 right-1/3 h-56 w-56 rounded-full bg-[#DDBBA6]/30 blur-2xl" />

          {bodyType ? (
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
              {/* ซ้าย: ผลวิเคราะห์ */}
              <div className="flex flex-col gap-4 max-w-xl flex-1">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#D9BBA8] bg-white/50 px-4 py-2 w-fit">
                  <span className="h-2 w-2 rounded-full bg-[#A77D65]" />
                  <span className="text-xs font-semibold tracking-widest text-[#806B5E]">
                    ผลการวิเคราะห์รูปร่างของคุณ
                  </span>
                </div>

                <h2 className="text-3xl md:text-4xl font-bold text-[#49352D]">
                  {BODY_TYPE_LABELS[bodyType.body_type] ?? bodyType.body_type}
                </h2>

                <div className="flex flex-col gap-y-1 text-sm font-medium text-[#685246] border-y border-[#DCC3B3]/60 py-3">
                  {user && body && (
                    <span>
                      <IonIcon icon={personOutline} className="mr-1" />
                      {user.name ?? "ผู้ใช้"} · สูง {body.height} ซม. · น้ําหนัก{" "}
                      {body.weight} กก.
                    </span>
                  )}
                  {body && (
                    <span>
                      <IonIcon icon={bodyOutline} className="mr-1" />
                      อก {body.chest} / เอว {body.waist} / สะโพก {body.hips}{" "}
                      นิ้ว
                    </span>
                  )}
                </div>

                {bodyType.description && (
                  <p className="text-sm leading-relaxed text-[#49352D]/90">
                    {bodyType.description}
                  </p>
                )}

                <div className="flex justify-center w-full">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleAnalyze}
                    disabled={analyzeLoading}
                    className="rounded-full shadow-lg shadow-[#806B5E]/20 transition-all duration-300 hover:-translate-y-1"
                  >
                    {analyzeLoading ? "กําลังวิเคราะห์..." : "วิเคราะห์ใหม่"}
                  </Button>
                </div>
              </div>

              {/* ขวา: หุ่นช่างตัด — path เดียวที่คำนวณจากค่าวัดจริง + body type */}
              <div className="w-full max-w-[300px] shrink-0 sm:max-w-[330px]">
                <DressForm
                  bust={body?.chest ?? null}
                  waist={body?.waist ?? null}
                  hip={body?.hips ?? null}
                  bodyType={bodyType.body_type}
                  className="h-auto w-full"
                />
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="flex flex-col gap-4 max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#D9BBA8] bg-white/50 px-4 py-2 w-fit">
                  <span className="h-2 w-2 rounded-full bg-[#A77D65]" />
                  <span className="text-xs font-semibold tracking-widest text-[#806B5E]">
                    AI Body Analysis
                  </span>
                </div>

                <h2 className="text-3xl md:text-4xl font-bold text-[#49352D]">
                  วิเคราะห์รูปร่าง
                  <br />
                  <span className="text-[#A77D65]">ด้วย AI</span>
                </h2>

                <p className="text-sm leading-7 text-[#806B5E] md:text-base">
                  {body
                    ? "พบข้อมูลสัดส่วนแล้ว กดปุ่มด้านล่างเพื่อให้ AI ช่วยประมวลผลรูปร่างของคุณ"
                    : "กรุณากรอกข้อมูลสัดส่วนร่างกายก่อน เพื่อให้ AI วิเคราะห์ Body Type"}
                </p>

                {/* กดวิเคราะห์ตอนยังไม่ login จะเด้งให้ login ก่อน */}
                <div className="flex justify-center w-full">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleAnalyze}
                    disabled={analyzeLoading}
                    className="rounded-full shadow-lg shadow-[#806B5E]/20 transition-all duration-300 hover:-translate-y-1"
                  >
                    {analyzeLoading ? "กําลังวิเคราะห์..." : "วิเคราะห์"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {analyzeError && (
            <p className="relative z-10 mt-4 text-sm font-semibold text-red-600">
              {analyzeError}
            </p>
          )}
        </section>
        )}

        {bodyType && (
          <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2 flex-wrap">
            {OCCASIONS.map((occasion) => (
              <button
                key={occasion}
                type="button"
                onClick={() => setSelectedOccasion(occasion)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  selectedOccasion === occasion
                    ? "border-[#3E2C25] bg-[#3E2C25] text-white"
                    : "border-[#DCC3B3] bg-white text-[#49352D] hover:bg-primary"
                }`}
              >
                {occasion}
              </button>
            ))}
          </div>

          {/* สลับโหมด — โอกาสที่เลือกไว้ไม่รีเซ็ต */}
          <div
            role="tablist"
            aria-label="โหมดการเลือกชุด"
            className="inline-flex w-fit shrink-0 rounded-full border border-[#E8D6C5] bg-[#FCF8F3] p-1"
          >
            {MODES.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={picker.mode === key}
                onClick={() => dispatchPicker({ type: "mode", mode: key })}
                className={`rounded-full px-4 py-1.5 text-sm transition ${
                  picker.mode === key
                    ? "bg-[#241C16] text-[#FCF8F3]"
                    : "text-[#8A7465] hover:text-[#241C16]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          </section>
        )}

        {/* โหมดเลือกทีละชิ้น */}
        {bodyType && picker.mode === "pick" && (
          user ? (
            <PieceByPiece
              state={picker}
              dispatch={dispatchPicker}
              products={pickProducts}
              loading={pickLoading}
              error={pickError}
              onRetry={loadPickProducts}
              shops={shops}
              bodyType={bodyType.body_type}
              bust={body?.chest ?? null}
              waist={body?.waist ?? null}
              hip={body?.hips ?? null}
              onBeforeLeave={savePickerState}
            />
          ) : (
            <p className="rounded-xl border border-[#DCC3B3] bg-primary px-4 py-6 text-center text-sm text-[#685246]">
              เข้าสู่ระบบเพื่อเลือกสินค้าที่เหมาะกับคุณ
            </p>
          )
        )}

        {/* Outfit Section */}
        {bodyType && picker.mode === "auto" && (
          <section ref={looksSectionRef} className="flex scroll-mt-24 flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-bold text-[#49352D] md:text-2xl">
                  {!looksLoading && allLooks.length > 0 ? `${allLooks.length} ` : ""}ลุค
                  {selectedOccasion}ที่คัดให้คุณ
                </h2>
                <p className="text-sm text-secondary/60 mt-0.5">
                  {brandId
                    ? `จากร้าน ${shops.find((shop) => shop.id === brandId)?.brand_name ?? "ที่เลือก"}`
                    : "จากทุกร้านค้า"}{" "}
                  · เหมาะกับโอกาส{selectedOccasion}และรูปร่าง{" "}
                  {BODY_TYPE_LABELS[bodyType.body_type] ?? bodyType.body_type}
                </p>
              </div>
              {user && (
                <div className="flex shrink-0 items-center gap-2">
                  <ShopFilter
                    shops={shops}
                    selectedShop={selectedShop}
                    onChange={(shopId) => dispatch(setSelectedShop(shopId))}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 rounded-full"
                    onClick={() => loadLooks(true)}
                    disabled={looksLoading}
                  >
                    {looksLoading ? "กําลังจัดลุค..." : "สุ่มลุคใหม่"}
                  </Button>
                </div>
              )}
            </div>

            {!user ? (
              <p className="rounded-xl border border-[#DCC3B3] bg-primary px-4 py-6 text-center text-sm text-[#685246]">
                เข้าสู่ระบบเพื่อดูลุคที่คัดให้คุณ
              </p>
            ) : looksLoading ? (
              <>
              <p className="text-sm text-[#9A8577]">
                AI กำลังจับคู่ทุกลุคที่เหมาะกับคุณ — ถ้าร้านมีสินค้าเยอะอาจใช้เวลาสักครู่
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10">
                {Array.from({ length: LOOKS_PER_PAGE }, (_, i) => (
                  <div
                    key={i}
                    className="animate-pulse rounded-2xl border border-[#DCC3B3] bg-white p-2"
                  >
                    <div className="aspect-[4/3] rounded-xl bg-primary" />
                    <div className="flex flex-col gap-2 px-1.5 pb-1.5 pt-3">
                      <div className="h-4 w-32 rounded bg-primary" />
                      <div className="h-3 w-24 rounded bg-primary" />
                      <div className="mt-1 flex items-center justify-between">
                        <div className="h-4 w-16 rounded bg-primary" />
                        <div className="h-7 w-16 rounded-full bg-primary" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              </>
            ) : looksError ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-[#DCC3B3] px-4 py-6">
                <p className="text-sm font-semibold text-red-600">{looksError}</p>
                <Button variant="secondary" size="sm" onClick={() => loadLooks()}>
                  ลองใหม่
                </Button>
              </div>
            ) : (
              <>
                {looks?.notice && (
                  <p className="rounded-xl bg-primary px-4 py-2 text-sm text-[#685246]">
                    {looks.notice}
                  </p>
                )}
                {pageLooks.length > 0 && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10">
                    {pageLooks.map((look) => (
                      <LookCard
                        key={lookKey(look)}
                        look={look}
                        onOpen={setOpenLook}
                        onTryOn={handleTryOn}
                      />
                    ))}
                  </div>
                )}
                <LookPagination page={page} totalPages={totalPages} onChange={changePage} />
              </>
            )}

            {openLook && (
              <LookDetailModal
                look={openLook}
                occasion={selectedOccasion}
                bodyTypeLabel={BODY_TYPE_LABELS[bodyType.body_type] ?? bodyType.body_type}
                onClose={handleCloseLook}
                onTryOn={handleTryOn}
                onOpenProduct={handleOpenProduct}
              />
            )}
          </section>
        )}
      </div>
    </main>
  );
}
