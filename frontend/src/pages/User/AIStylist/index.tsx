import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { IonIcon } from "@ionic/react";
import {
  gridOutline,
  personOutline,
  shuffleOutline,
  sparklesOutline,
} from "ionicons/icons";

import type { RootState } from "../../../store/store";
import { analyzeBodyType, getBodyType } from "../../../services/bodyTypeService";
import { getBody } from "../../../services/bodyService";
import { setBody } from "../../../store/bodySlice";
import { setBodyType } from "../../../store/bodyTypeSlice";
import { bodyTypeLabel } from "../../../utils/bodyType";
import Button from "../../../components/Button";
import { useRequireAuth } from "../../../hooks/useRequireAuth";
import {
  fetchShops,
  fetchStylistProducts,
  getStylistLooks,
  isLikedLooksFull,
  type StylistProduct,
} from "../../../services/stylistService";
import type { StylistLook, StylistLooksResult } from "../../../types/stylist";
import DressForm from "./components/DressForm";
import CardSkeletonGrid from "./components/CardSkeletonGrid";
import LookCard from "./components/LookCard";
import { apiErrorMessage, apiRetryAfter } from "../../../services/api";
import LookDetailModal from "./components/LookDetailModal";
import LookPagination from "./components/LookPagination";
import LikeLimitDialog from "./components/LikeLimitDialog";
import {
  activeClass,
  focusRingClass,
  idleClass,
  imageBgClass,
  noticeClass,
  panelClass,
} from "./components/stylistTheme";
import { lookKey } from "./components/lookUtils";
import { likedLookKey, type LikedStylistLook } from "../../../store/stylistLikesSlice";
import { useSavedLookActions } from "../../../hooks/useSavedLooks";
import ShopFilter from "../../../components/shop/ShopFilter";
import type { Shop } from "../../../services/shopService";
import PieceByPiece from "./components/pieceByPiece/PieceByPiece";
import {
  normalizeOccasion,
  pickerReducer,
  type StylistMode,
  type StylistPickerState,
} from "./components/pieceByPiece/pickerLogic";
import { setSelectedShop } from "../../../store/uiSlice";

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

const MODES: { key: StylistMode; label: string; icon: string }[] = [
  { key: "auto", label: "จัดลุคให้เลย", icon: sparklesOutline },
  { key: "pick", label: "เลือกทีละชิ้น", icon: gridOutline },
];

const NO_LIKED_LOOKS: LikedStylistLook[] = [];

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
  // ขอลุคใหม่บ่อยเกินโควตา AI → นับถอยหลัง แล้วโหลดคำขอเดิมให้เองเมื่อครบเวลา
  const [retry, setRetry] = useState<{ seconds: number; refresh: boolean } | null>(null);
  // ถูกใจ/เลิกถูกใจลุคไม่สำเร็จ
  const [likeError, setLikeError] = useState<string | null>(null);
  // ถูกใจครบ 100 ลุค → รอผู้ใช้ยืนยันให้ลบลุคเก่าสุดอัตโนมัติ
  const [pendingLike, setPendingLike] = useState<Omit<LikedStylistLook, "id" | "created_at"> | null>(null);
  const [replacingOldest, setReplacingOldest] = useState(false);
  const { likeStylist, unlikeStylist } = useSavedLookActions();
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
          apiErrorMessage(err, "โหลดสินค้าไม่สําเร็จ กรุณาลองใหม่"),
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
          const retryAfter = apiRetryAfter(err);
          if (retryAfter !== null) {
            // กด "สุ่มลุคใหม่" → ยังดูลุคเดิมได้ระหว่างรอ / ขอโอกาสใหม่ → ยังไม่มีลุคให้ดู
            if (!refresh) setLooks(null);
            setRetry({ seconds: retryAfter, refresh });
            return;
          }
          setLooks(null);
          setLooksError(
            apiErrorMessage(err, "โหลดลุคแนะนําไม่สําเร็จ กรุณาลองใหม่"),
          );
        })
        .finally(() => {
          if (isLatest()) setLooksLoading(false);
        });
    },
    [selectedOccasion, brandId],
  );

  const loadLooks = (refresh = false) => {
    setRetry(null);
    setLooksLoading(true);
    setLooksError(null);
    fetchLooks(refresh);
  };

  useEffect(() => {
    if (!canLoadLooks) return;
    let ignore = false;
    Promise.resolve().then(() => {
      if (ignore) return;
      setRetry(null);
      setLooksLoading(true);
    });
    fetchLooks(false);
    return () => {
      ignore = true;
    };
  }, [canLoadLooks, bodyTypeKey, fetchLooks]);

  // นับถอยหลังทีละวินาที → ครบแล้วขอใหม่อัตโนมัติ (เปลี่ยนโอกาส/ร้าน = เริ่มโหลดใหม่ ตัวนับถูกล้าง)
  useEffect(() => {
    if (!retry) return;
    const timer = setTimeout(() => {
      if (retry.seconds > 1) {
        setRetry({ ...retry, seconds: retry.seconds - 1 });
        return;
      }
      setRetry(null);
      setLooksLoading(true);
      fetchLooks(retry.refresh);
    }, 1000);
    return () => clearTimeout(timer);
  }, [retry, fetchLooks]);

  const handleTryOn = (productIds: string[]) => {
    navigate("/tryon", { state: { productIds } });
  };

  // ลุคที่กดถูกใจ → My Outfit แท็บ "ลุค AI Stylist" (เก็บแยกจากลุคของหน้า Visual Try-On)
  const likedLooks =
    useSelector((state: RootState) => (user ? state.stylistLikes.looksByUser[user.id] : undefined)) ?? NO_LIKED_LOOKS;
  const savedLookIdByKey = new Map(likedLooks.map((liked) => [likedLookKey(liked.productIds), liked.id] as const));

  // กดหัวใจ → บันทึก/ลบใน DB (stylist_liked_looks) — ไม่สำเร็จแล้วแจ้งข้อความ
  const handleToggleLike = (look: StylistLook) => {
    if (!requireAuth() || !user) return;
    setLikeError(null);
    const productIds = look.items.map((item) => item.id);
    const saved = likedLooks.find((liked) => likedLookKey(liked.productIds) === likedLookKey(productIds));
    if (saved) {
      unlikeStylist(user.id, saved).catch((err: unknown) =>
        setLikeError(apiErrorMessage(err, "เลิกถูกใจไม่สำเร็จ กรุณาลองใหม่")),
      );
      return;
    }
    const newLook = {
      name: look.name,
      occasion: normalizeOccasion(selectedOccasion),
      reason: look.reason,
      productIds,
    };
    likeStylist(user.id, newLook).catch((err: unknown) => {
      // ครบ 100 ลุค → ถามก่อนลบลุคเก่าสุด
      if (isLikedLooksFull(err)) setPendingLike(newLook);
      else setLikeError(apiErrorMessage(err, "ถูกใจลุคไม่สำเร็จ กรุณาลองใหม่"));
    });
  };

  // ยืนยัน → backend ลบลุคเก่าสุดแล้วเพิ่มลุคนี้ / ยกเลิก → ไม่เพิ่ม (ไปลบเองใน My Outfit)
  const confirmReplaceOldest = () => {
    if (!user || !pendingLike) return;
    setReplacingOldest(true);
    likeStylist(user.id, pendingLike, { replaceOldest: true })
      .then(() => setPendingLike(null))
      .catch((err: unknown) => {
        setPendingLike(null);
        setLikeError(apiErrorMessage(err, "ถูกใจลุคไม่สำเร็จ กรุณาลองใหม่"));
      })
      .finally(() => setReplacingOldest(false));
  };
  const cancelReplaceOldest = useCallback(() => setPendingLike(null), []);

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
    // overflow-clip (ไม่ใช่ hidden) — ไม่สร้าง scroll container แถบซ้ายโหมดเลือกทีละชิ้นจึงยัง sticky ได้
    <main className="relative isolate min-h-screen overflow-clip bg-[#FAF7F4]">
      {/* แสงฟุ้งตกแต่งพื้นหลัง */}
      <div className="pointer-events-none absolute -left-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#E9DCC4]/60 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 top-1/3 -z-10 h-[32rem] w-[32rem] rounded-full bg-[#F0E2CC]/60 blur-3xl" />

      <div className="mx-auto flex max-w-[1400px] flex-col gap-8 px-5 py-8 md:px-10 lg:px-14 lg:py-12">
        <header className="text-left">
          <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#A8854A]">Personal Styling</p>
          <h1 className="mb-0 mt-2 text-3xl font-semibold leading-tight text-secondary md:text-[42px]">
            AI <span className="font-display font-normal italic text-[#A8854A]">Stylist</span>
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#8A7F72]">
            ลุคที่คัดมาให้เข้ากับรูปร่างและโอกาสของคุณ
          </p>
        </header>
      </div>

    <main className="min-h-screen bg-white text-center">
      <div className="mx-auto max-w-[1400px] px-5 py-7 md:px-10 lg:px-14 flex flex-col gap-6">
        {/* Body Type Card */}
        {pageLoading || pageError ? (
          <section className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-white via-[#FBF7EF] to-[#F0E2CC] p-6 text-left shadow-[0_30px_60px_-40px_rgba(59,44,37,0.45)] ring-1 ring-[#C9A66B]/20 md:px-10 md:py-9 flex min-h-[240px] flex-col justify-center">
            {pageLoading ? (
              <div className="relative z-10 flex flex-col gap-4 animate-pulse">
                <div className="h-7 w-52 rounded-full bg-[#EEDFCF]/70" />
                <div className="h-10 w-72 rounded-lg bg-[#EEDFCF]/70" />
                <div className="h-4 w-64 rounded bg-[#EEDFCF]/70" />
                <div className="h-4 w-56 rounded bg-[#EEDFCF]/70" />
                <div className="h-4 w-80 rounded bg-[#EEDFCF]/70" />
                <div className="h-9 w-36 rounded-full bg-[#EEDFCF]/70" />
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
        <section className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-white via-[#FBF7EF] to-[#F0E2CC] p-6 text-left shadow-[0_30px_60px_-40px_rgba(59,44,37,0.45)] ring-1 ring-[#C9A66B]/20 md:px-10 md:py-9">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border border-[#C9A66B]/25" />
          <div className="pointer-events-none absolute -right-6 -top-6 h-40 w-40 rounded-full border border-[#C9A66B]/20" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-[#C9A66B]/10 blur-3xl" />

          {bodyType ? (
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
              {/* ซ้าย: ผลวิเคราะห์ */}
              <div className="flex flex-col gap-4 max-w-xl flex-1">
                <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/70 px-4 py-2 ring-1 ring-inset ring-[#C9A66B]/30">
                  <IonIcon icon={sparklesOutline} className="text-sm text-[#A8854A]" />
                  <span className="text-xs font-medium tracking-wide text-[#7A5C2E]">
                    ผลการวิเคราะห์รูปร่างของคุณ
                  </span>
                </div>

                <h2 className="text-3xl font-semibold leading-tight text-secondary md:text-4xl">
                  {bodyTypeLabel(bodyType.body_type)}
                </h2>

                <div className="flex flex-col gap-y-1 border-y border-[#C9A66B]/25 py-3 text-sm font-medium text-secondary/75">
                  {user && body && (
                    <span>
                      <IonIcon icon={personOutline} className="mr-1.5 align-[-2px] text-[#A8854A]" />
                      {user.name ?? "ผู้ใช้"} · สูง {body.height} ซม. · น้ําหนัก{" "}
                      {body.weight} กก.
                    </span>
                  )}
                </div>

                {bodyType.description && (
                  <p className="text-sm leading-relaxed text-secondary/80">
                    {bodyType.description}
                  </p>
                )}

                <div className="flex w-full">
                  <Button
                    variant="outline"
                    size="md"
                    onClick={handleAnalyze}
                    disabled={analyzeLoading}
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
                <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/70 px-4 py-2 ring-1 ring-inset ring-[#C9A66B]/30">
                  <IonIcon icon={sparklesOutline} className="text-sm text-[#A8854A]" />
                  <span className="text-xs font-medium tracking-wide text-[#7A5C2E]">
                    AI Body Analysis
                  </span>
                </div>

                <h2 className="text-3xl font-semibold leading-tight text-secondary md:text-4xl">
                  วิเคราะห์รูปร่าง
                  <br />
                  <span className="font-display font-normal italic text-[#A8854A]">ด้วย AI</span>
                </h2>

                <p className="text-sm leading-7 text-[#8A7F72] md:text-base">
                  {body
                    ? "พบข้อมูลสัดส่วนแล้ว กดปุ่มด้านล่างเพื่อให้ AI ช่วยประมวลผลรูปร่างของคุณ"
                    : "กรุณากรอกข้อมูลสัดส่วนร่างกายก่อน เพื่อให้ AI วิเคราะห์ Body Type"}
                </p>

                {/* กดวิเคราะห์ตอนยังไม่ login จะเด้งให้ login ก่อน */}
                <div className="flex w-full">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleAnalyze}
                    disabled={analyzeLoading}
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
          <section className={`flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:px-6 ${panelClass}`}>
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((occasion) => (
              <button
                key={occasion}
                type="button"
                onClick={() => setSelectedOccasion(occasion)}
                aria-pressed={selectedOccasion === occasion}
                className={`h-9 rounded-full px-4 text-sm transition-all duration-200 ${focusRingClass} ${
                  selectedOccasion === occasion ? `font-medium ${activeClass}` : idleClass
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
            className="inline-flex w-fit shrink-0 rounded-full bg-primary/70 p-1 ring-1 ring-inset ring-secondary/[0.06]"
          >
            {MODES.map(({ key, label, icon }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={picker.mode === key}
                onClick={() => dispatchPicker({ type: "mode", mode: key })}
                className={`flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm transition-all duration-200 ${focusRingClass} ${
                  picker.mode === key
                    ? "bg-white font-medium text-secondary shadow-[0_1px_3px_rgba(59,44,37,0.15)]"
                    : "text-secondary/60 hover:text-secondary"
                }`}
              >
                <IonIcon icon={icon} className={picker.mode === key ? "text-[#A8854A]" : ""} />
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
            <p className={`px-4 py-8 text-center ${noticeClass}`}>
              เข้าสู่ระบบเพื่อเลือกสินค้าที่เหมาะกับคุณ
            </p>
          )
        )}

        {/* Outfit Section */}
        {bodyType && picker.mode === "auto" && (
          <section ref={looksSectionRef} className="flex scroll-mt-24 flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="text-left">
                <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#A8854A]">Curated Looks</p>
                <h2 className="mb-0 mt-1.5 text-xl font-semibold text-secondary md:text-2xl">
                  {!looksLoading && allLooks.length > 0 ? `${allLooks.length} ` : ""}ลุค
                  {selectedOccasion}ที่คัดให้คุณ
                </h2>
                <p className="mt-1 text-sm text-secondary/60">
                  {brandId
                    ? `จากร้าน ${shops.find((shop) => shop.id === brandId)?.brand_name ?? "ที่เลือก"}`
                    : "จากทุกร้านค้า"}{" "}
                  · เหมาะกับโอกาส{selectedOccasion}และรูปร่าง{" "}
                  {bodyTypeLabel(bodyType.body_type)}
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
                    size="md"
                    className="shrink-0"
                    onClick={() => loadLooks(true)}
                    disabled={looksLoading || retry !== null}
                  >
                    <IonIcon icon={shuffleOutline} className="text-base text-[#A8854A]" />
                    {looksLoading ? "กําลังจัดลุค..." : "สุ่มลุคใหม่"}
                  </Button>
                </div>
              )}
            </div>

            {!user ? (
              <p className={`px-4 py-8 text-center ${noticeClass}`}>
                เข้าสู่ระบบเพื่อดูลุคที่คัดให้คุณ
              </p>
            ) : looksLoading ? (
              <>
              <p className="text-left text-sm text-[#8A7F72]">
                AI กำลังจับคู่ทุกลุคที่เหมาะกับคุณ — ถ้าร้านมีสินค้าเยอะอาจใช้เวลาสักครู่
              </p>
              <CardSkeletonGrid
                count={LOOKS_PER_PAGE}
                gridClassName="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-10"
                cardClassName="rounded-[22px] bg-white ring-1 ring-secondary/[0.07]"
                barClassName={imageBgClass}
              />
              </>
            ) : retry && !looks ? (
              <p
                role="status"
                className={`px-4 py-8 text-center ${noticeClass}`}
              >
                ขอลุคใหม่บ่อยเกินไป — จะโหลดลุคให้อัตโนมัติในอีก {retry.seconds} วินาที
              </p>
            ) : looksError ? (
              <div className={`flex flex-col items-center gap-3 px-4 py-10 ${panelClass}`}>
                <p className="text-sm font-semibold text-red-600">{looksError}</p>
                <Button variant="secondary" size="sm" onClick={() => loadLooks()}>
                  ลองใหม่
                </Button>
              </div>
            ) : (
              <>
                {retry && (
                  <p role="status" className={`px-4 py-2.5 text-left ${noticeClass}`}>
                    ขอลุคใหม่บ่อยเกินไป — จะสุ่มลุคใหม่ให้อัตโนมัติในอีก {retry.seconds} วินาที
                  </p>
                )}
                {looks?.notice && (
                  <p className={`px-4 py-2.5 text-left ${noticeClass}`}>
                    {looks.notice}
                  </p>
                )}
                {likeError && (
                  <p role="alert" className="text-sm font-semibold text-red-600">
                    {likeError}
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
                        liked={savedLookIdByKey.has(likedLookKey(look.items.map((item) => item.id)))}
                        onToggleLike={handleToggleLike}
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
                bodyTypeLabel={bodyTypeLabel(bodyType.body_type)}
                onClose={handleCloseLook}
                onTryOn={handleTryOn}
                onOpenProduct={handleOpenProduct}
              />
            )}

            <LikeLimitDialog
              open={pendingLike !== null}
              loading={replacingOldest}
              onConfirm={confirmReplaceOldest}
              onCancel={cancelReplaceOldest}
            />
          </section>
        )}
      </div>
    </main>
  );
}
