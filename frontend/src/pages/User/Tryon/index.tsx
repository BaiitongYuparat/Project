import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { useLocation } from "react-router-dom";

import { getProducts, type Product } from "../../../services/productService";
import ModelPicker, { type SubjectMode } from "../../../components/tryon/ModelPicker";
import GarmentPicker from "../../../components/tryon/GarmentPicker";
import SavedLooks from "../../../components/tryon/SavedLooks";
import ResultActions from "../../../components/tryon/ResultActions";
import QuotaNotice from "../../../components/tryon/QuotaNotice";
import TryOnCanvas from "../../../components/tryon/TryOnCanvas";
import {
  ANGLES,
  colorOf,
  hasView,
  slotOf,
  type Angle,
  type ColorSelection,
  type GarmentSlot,
  type TryOnSubject,
} from "../../../components/tryon/types";
import type { RootState } from "../../../store/store";
import { saveSession, type SavedLook } from "../../../store/tryonSlice";
import { useRequireAuth } from "../../../hooks/useRequireAuth";
import { useSavedLookActions } from "../../../hooks/useSavedLooks";
import { apiErrorMessage } from "../../../services/api";
import {
  failedJobMessage,
  getTryOn,
  startTryOn,
  tryOnErrorMessage,
  waitForTryOn,
} from "../../../services/tryonService";

import Button from "../../../components/Button";

// ช่องที่ชนกัน: เลือกเดรส/ชุดเซ็ต จะเอาเสื้อ+กางเกงออก และกลับกัน
const CONFLICTS: Record<GarmentSlot, GarmentSlot[]> = {
  top: ["top", "full"],
  bottom: ["bottom", "full"],
  full: ["top", "bottom", "full"],
  accessory: [],
};

const NO_LOOKS: SavedLook[] = [];

export default function TryOnPage() {
  const location = useLocation();
  // preset จากหน้าอื่น: productId = ชิ้นเดียว (Shop / My Outfit), productIds = ทั้งลุค (AI Stylist)
  // lookId = ลุคที่บันทึกไว้ (My Outfit), colorId = สีที่เลือกมากับ productId
  const preset = location.state as {
    productId?: string;
    productIds?: string[];
    colorId?: string;
    lookId?: string;
  } | null;
  const presetIds = preset?.productIds?.length
    ? preset.productIds
    : preset?.productId
      ? [preset.productId]
      : [];
  // มี preset สินค้ามา → ไม่เอา selection เดิมจาก session มาทับ
  const presetProductId = presetIds[0];
  const requireAuth = useRequireAuth();
  const { saveTryOn, removeTryOn } = useSavedLookActions();
  const dispatch = useDispatch();
  const store = useStore<RootState>();
  const user = useSelector((state: RootState) => state.user.user);
  const authChecked = useSelector((state: RootState) => state.user.authChecked);
  const looks = useSelector((state: RootState) => (user ? state.tryon.looksByUser[user.id] : undefined)) ?? NO_LOOKS;

  const [subject, setSubject] = useState<TryOnSubject | null>(null);
  const [angle, setAngle] = useState<Angle>("front");
  // null = เพิ่งเข้าหน้า ยังไม่ได้เลือก "รูปของฉัน / โมเดล"
  const [mode, setMode] = useState<SubjectMode>(null);
  // สั่งให้ ModelPicker เลือกผู้ลองตาม key (กู้คืน session / ใช้ลุคที่บันทึก)
  const [requestedSubject, setRequestedSubject] = useState<{ key: string; nonce: number } | null>(null);
  // กู้คืนสถานะจาก store เสร็จแล้ว — หลังจากนี้ค่อยเริ่มบันทึก session
  const [hydrated, setHydrated] = useState(false);
  // งานที่กำลังสร้างอยู่ — เก็บใน session เพื่อ poll ต่อได้ถ้า refresh / ออกจากหน้า
  const [pendingJob, setPendingJob] = useState<{ id: string; signature: string; label: string } | null>(null);
  const [savingName, setSavingName] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[] | null>(null);
  const [productsError, setProductsError] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(presetIds);
  const [notice, setNotice] = useState("");
  // สีที่เลือกต่อสินค้า (ไม่มี = สีแรก)
  const [colorSelection, setColorSelection] = useState<ColorSelection>(
    presetProductId && preset?.colorId ? { [presetProductId]: preset.colorId } : {},
  );

  const [generating, setGenerating] = useState(false);
  // เพิ่มค่าเมื่อ gen เสร็จ เพื่อให้ QuotaNotice ดึงโควตาล่าสุด
  const [quotaRefresh, setQuotaRefresh] = useState(0);
  // ผลลัพธ์ล่าสุด — แสดงค้างไว้จนกว่าจะสร้างภาพใหม่ (เปลี่ยนโมเดล/มุม/ชุดไม่ทำให้ภาพหาย)
  const [result, setResult] = useState<{ id: string; url: string; signature: string; label: string; reported?: boolean; reportable?: boolean } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // สิ่งที่กำลัง gen อยู่ — ให้หน้าจอแสดงตามนี้จนกว่าจะเสร็จ แม้ state ปัจจุบันจะเปลี่ยน
  const [pending, setPending] = useState<{
    subject: TryOnSubject;
    angle: Angle;
    garments: Product[];
    colorSelection: ColorSelection;
  } | null>(null);
  // ใช้ ref กัน stale closure (effect ใน ModelPicker เรียก onSubjectChange ได้ทุกเมื่อ)
  const generatingRef = useRef(false);

  useEffect(() => {
    getProducts()
      .then(setProducts)
      .catch((err) => {
        console.error("Load products failed:", err);
        setProductsError("โหลดสินค้าไม่สำเร็จ");
        setProducts([]);
      });
  }, []);

  const productById = useMemo(
    () => new Map((products ?? []).map((p) => [p.id, p])),
    [products],
  );

  const garments = useMemo(
    () => selectedIds.map((id) => productById.get(id)).filter((p): p is Product => !!p),
    [selectedIds, productById],
  );

  const canGenerate = !!subject && garments.length > 0 && !generating;

  // สินค้า + สีที่จะส่งไป gen (สีแรกถ้ายังไม่ได้เลือก)
  const items = garments.map((g) => ({ product_id: g.id, color_id: colorOf(g, colorSelection) }));
  const signature = `${subject?.key ?? ""}|${angle}|${items.map((i) => `${i.product_id}:${i.color_id ?? ""}`).join(",")}`;
  const resultUrl = result?.url ?? null;
  // ตัวเลือกปัจจุบันไม่ตรงกับภาพที่แสดงอยู่ → บอกให้กดสร้างใหม่
  const resultStale = !!result && result.signature !== signature;
  // รูป "ก่อน" สำหรับเทียบ — ใช้ได้เฉพาะเมื่อผลลัพธ์เป็นของโมเดล/มุมเดียวกับที่เลือกอยู่
  const beforeUrl =
    result && subject && result.signature.startsWith(`${subject.key}|${angle}|`)
      ? subject.images[angle] ?? null
      : null;

  // ภาพผลลัพธ์แสดงเฉพาะเมื่อเป็นของโมเดล/มุมที่เลือกอยู่ — เปลี่ยนโมเดลหรือมุมแล้วให้โชว์รูปโมเดลนั้น (ผลลัพธ์ยังเก็บไว้ กลับมาเลือกโมเดลเดิมก็เห็นอีก)
  const showResult = !!result && (!subject || result.signature.startsWith(`${subject.key}|${angle}|`));

  // ออกจากหน้า → หยุด poll (งานยังรันต่อที่ backend และกลับมา poll ต่อได้จาก pendingJob ใน session)
  useEffect(() => () => abortRef.current?.abort(), []);

  const angleLabelOf = (a: Angle) => ANGLES.find((x) => x.key === a)?.label ?? a;

  // ผลของงาน: สำเร็จ → แสดงภาพ, ไม่สำเร็จ → แจ้งสาเหตุ
  const applyDone = (done: Awaited<ReturnType<typeof getTryOn>>, sig: string, label: string) => {
    if (done.status === "SUCCESS" && done.image_url) {
      setResult({ id: done.id, url: done.image_url, signature: sig, label, reported: done.reported, reportable: done.reportable });
    } else {
      setNotice(failedJobMessage(done.error_code));
    }
  };

  const applyLook = (look: SavedLook) => {
    if (generatingRef.current) return;
    const present = look.items.filter((i) => products?.some((p) => p.id === i.product_id));
    setMode(look.mode);
    setAngle(look.angle);
    setRequestedSubject({ key: look.subjectKey, nonce: Date.now() });
    setSelectedIds(present.map((i) => i.product_id));
    setColorSelection(
      Object.fromEntries(present.flatMap((i) => (i.color_id ? [[i.product_id, i.color_id] as const] : []))),
    );
    setSavingName(null);
    setNotice(
      present.length < look.items.length
        ? `สินค้า ${look.items.length - present.length} ชิ้นในลุคนี้ไม่มีให้เลือกแล้ว`
        : "",
    );
    const sig = `${look.subjectKey}|${look.angle}|${look.items.map((i) => `${i.product_id}:${i.color_id ?? ""}`).join(",")}`;
    getTryOn(look.resultId)
      .then((job) => {
        if (job.status === "SUCCESS" && job.image_url) {
          setResult({ id: job.id, url: job.image_url, signature: sig, label: `${look.subjectName} · ${angleLabelOf(look.angle)}`, reported: job.reported, reportable: job.reportable });
        } else {
          setNotice("ไม่พบภาพของลุคนี้ กดสร้างภาพใหม่ได้เลย");
        }
      })
      .catch(() => setNotice("ไม่พบภาพของลุคนี้ กดสร้างภาพใหม่ได้เลย"));
  };

  // กู้คืนสถานะที่ค้างไว้ (refresh / กลับมาหน้านี้) — รอรู้ผู้ใช้ + โหลดสินค้าเสร็จก่อน
  useEffect(() => {
    if (hydrated || !authChecked || products === null) return;

    // เลื่อนไปทำนอก effect body (ตั้ง state หลายตัวพร้อมกัน) — cleanup กันรันซ้ำตอน StrictMode
    const timer = setTimeout(() => {
      const session = store.getState().tryon.session;
      if (session && session.userId === (user?.id ?? null)) {
        setMode(session.mode);
        if (session.mode) {
          setAngle(session.angle);
          if (session.subjectKey) setRequestedSubject({ key: session.subjectKey, nonce: Date.now() });
        }
        // มาจากปุ่ม "ลองใส่" ของสินค้า → ใช้สินค้านั้น ไม่ทับด้วยของเดิม
        if (!presetProductId) {
          const ids = session.selectedIds.filter((id) => products.some((p) => p.id === id));
          setSelectedIds(ids);
          setColorSelection(session.colorSelection);
        }
        if (session.result) {
          const { id, signature: sig, label } = session.result;
          getTryOn(id)
            .then((job) => job.status === "SUCCESS" && job.image_url && setResult({ id, url: job.image_url, signature: sig, label, reported: job.reported, reportable: job.reportable }))
            .catch((err) => console.error("Restore result failed:", err));
        }
        if (session.pendingJob) {
          const job = session.pendingJob;
          abortRef.current?.abort();
          const controller = new AbortController();
          abortRef.current = controller;
          generatingRef.current = true;
          setGenerating(true);
          setPendingJob(job);
          waitForTryOn(job.id, controller.signal)
            .then((done) => applyDone(done, job.signature, job.label))
            .catch((err) => {
              if (controller.signal.aborted) return;
              console.error("Resume try-on failed:", err);
              setNotice(tryOnErrorMessage(err));
            })
            .finally(() => {
              if (abortRef.current === controller) {
                generatingRef.current = false;
                setPendingJob(null);
                setGenerating(false);
              }
            });
        }
      }
      // มาจากหน้า My Outfit → โหลดลุคที่บันทึกไว้ทับ (ใช้ได้เฉพาะลุคของผู้ใช้ปัจจุบัน)
      const lookId = preset?.lookId;
      const look = user && lookId ? store.getState().tryon.looksByUser[user.id]?.find((l) => l.id === lookId) : undefined;
      if (look) applyLook(look);
      setHydrated(true);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, authChecked, products, user]);

  // บันทึกสถานะลง store (→ localStorage) ทุกครั้งที่เปลี่ยน
  useEffect(() => {
    if (!hydrated) return;
    dispatch(
      saveSession({
        userId: user?.id ?? null,
        mode,
        subjectKey: subject?.key ?? null,
        angle,
        selectedIds,
        colorSelection,
        result: result ? { id: result.id, signature: result.signature, label: result.label } : null,
        pendingJob,
      }),
    );
  }, [hydrated, dispatch, user, mode, subject, angle, selectedIds, colorSelection, result, pendingJob]);

  const handleSubjectChange = (next: TryOnSubject | null) => {
    if (!generatingRef.current) setSubject(next);
  };

  const handleAngleChange = (next: Angle) => {
    if (generatingRef.current) return;
    setAngle(next);
    // เอาสินค้าที่ไม่มีรูปมุมนี้ออกจากที่เลือกไว้
    const dropped = garments.filter((g) => !hasView(g, next));
    if (dropped.length > 0) {
      const ids = new Set(dropped.map((g) => g.id));
      setSelectedIds((prev) => prev.filter((id) => !ids.has(id)));
      setNotice(`เอาออก ${dropped.length} ชิ้นที่ไม่มีรูปมุมนี้: ${dropped.map((g) => g.name).join(", ")}`);
    } else {
      setNotice("");
    }
  };

  const handleModeChange = (next: Exclude<SubjectMode, null>) => {
    if (generatingRef.current) return;
    if (next === "me" && !requireAuth()) return;
    setMode(next);
    handleAngleChange("front");
  };

  const toggleGarment = (product: Product) => {
    if (generatingRef.current) return;
    setNotice("");
    setSelectedIds((prev) => {
      if (prev.includes(product.id)) return prev.filter((id) => id !== product.id);

      const slot = slotOf(product.category);
      const blocked = slot ? CONFLICTS[slot] : [];
      const kept = prev.filter((id) => {
        const other = productById.get(id);
        const otherSlot = other ? slotOf(other.category) : null;
        return !otherSlot || !blocked.includes(otherSlot);
      });
      return [...kept, product.id];
    });
  };

  const changeColor = (productId: string, colorId: string) => {
    if (generatingRef.current) return;
    setColorSelection((prev) => ({ ...prev, [productId]: colorId }));
  };

  const removeGarment = (productId: string) => {
    if (generatingRef.current) return;
    setSelectedIds((prev) => prev.filter((id) => id !== productId));
  };

  const handleGenerate = async () => {
    if (!canGenerate || !subject || !requireAuth()) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setNotice("");
    generatingRef.current = true;
    setPending({ subject, angle, garments, colorSelection });
    setGenerating(true);
    try {
      const label = `${subject.name} · ${angleLabelOf(angle)}`;
      const job = await startTryOn({
        view: angle,
        source: subject.key === "me" ? { type: "body" } : { type: "model", model_id: subject.key.replace(/^model:/, "") },
        items: items.map(({ product_id, color_id }) => (color_id ? { product_id, color_id } : { product_id })),
        // กดซ้ำตอนมีผลของชุดนี้อยู่แล้ว = ขอภาพใหม่ ไม่ใช่ขอภาพเดิม
        regenerate: !!resultUrl,
      });
      setPendingJob({ id: job.id, signature, label });
      // ผลเดิมจาก cache ตอบ SUCCESS ทันที ไม่ต้อง poll
      const done =
        job.status === "SUCCESS" ? await getTryOn(job.id) : await waitForTryOn(job.id, controller.signal);

      applyDone(done, signature, label);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error("Try-on failed:", err);
      setNotice(
        err instanceof DOMException && err.name === "TimeoutError"
          ? "ใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง"
          : tryOnErrorMessage(err),
      );
    } finally {
      setQuotaRefresh((n) => n + 1);
      if (abortRef.current === controller) {
        generatingRef.current = false;
        setPendingJob(null);
        setPending(null);
        setGenerating(false);
      }
    }
  };

  const alreadySaved = !!result && looks.some((l) => l.resultId === result.id);
  const canSaveLook = !!user && !!mode && !!subject && !!result && !resultStale && !generating;

  // บันทึกลุคลง DB (try_on_logs) — เปิดจากเครื่องอื่นก็เห็น
  const handleSaveLook = () => {
    if (!canSaveLook || !user || !mode || !subject || !result || savingName === null) return;
    saveTryOn(user.id, {
      id: result.id,
      name: savingName.trim() || `ลุค ${looks.length + 1}`,
      created_at: new Date().toISOString(),
      mode,
      subjectKey: subject.key,
      subjectName: subject.name,
      angle,
      items: items.map(({ product_id, color_id }) => ({ product_id, color_id })),
      resultId: result.id,
    })
      .then(() => {
        setSavingName(null);
        setNotice("บันทึกลุคแล้ว");
      })
      .catch((err: unknown) => setNotice(apiErrorMessage(err, "บันทึกลุคไม่สำเร็จ กรุณาลองใหม่")));
  };

  const hint = generating
    ? "กรุณารอสักครู่ ห้ามปิดหน้านี้"
    : !subject
    ? "เลือกโมเดลหรือใช้รูปของคุณเพื่อเริ่ม"
    : garments.length === 0
      ? "เลือกสินค้าอย่างน้อย 1 ชิ้นเพื่อเริ่ม"
      : resultStale
        ? "ตัวเลือกเปลี่ยนแล้ว กดสร้างภาพใหม่เพื่ออัปเดตภาพ"
        : `พร้อมสร้างภาพ ${garments.length} ชิ้น`;

  // ขั้นตอนปัจจุบัน: เลือกผู้ลอง → เลือกเสื้อผ้า → สร้างภาพ
  const steps = [
    { label: "เลือกผู้ลอง", done: !!subject },
    { label: "เลือกเสื้อผ้า", done: garments.length > 0 },
    { label: "สร้างภาพ AI", done: !!resultUrl && !resultStale },
  ];
  const currentStep = steps.findIndex((s) => !s.done);

  return (
    <div className="relative isolate overflow-hidden bg-[#FAF7F4]">
      {/* แสงฟุ้งตกแต่งพื้นหลัง */}
      <div className="pointer-events-none absolute -left-40 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-[#E9DCC4]/60 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 top-1/3 -z-10 h-[32rem] w-[32rem] rounded-full bg-[#F0E2CC]/60 blur-3xl" />

    <div className="mx-auto max-w-7xl px-2 py-5 min-[340px]:px-3 min-[340px]:py-6 sm:px-6 sm:py-8 lg:py-12">
      <header className="flex flex-col gap-6 text-left lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#A8854A]">AI Virtual Fitting</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight text-secondary md:text-[42px]">
            Try-On <span className="font-display font-normal italic text-[#A8854A]">Studio</span>
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#8A7F72]">
            มิกซ์แอนด์แมตช์ได้หลายชิ้นพร้อมกัน แล้วให้ AI สร้างภาพสวมใส่บนโมเดลหรือรูปของคุณเอง
          </p>
        </div>

        <ol className="flex items-center gap-1.5 sm:gap-3" aria-label="ขั้นตอนการลองชุด">
          {steps.map((s, i) => {
            const active = i === currentStep;
            return (
              <li key={s.label} className="flex shrink-0 items-center gap-2 sm:gap-3">
                {i > 0 && <span className={`h-px w-4 sm:w-8 ${steps[i - 1].done ? "bg-[#C9A66B]" : "bg-secondary/15"}`} />}
                <span
                  aria-current={active ? "step" : undefined}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
                    s.done
                      ? "bg-[#FBF7EF] text-[#7A5C2E] ring-[#C9A66B]/40"
                      : active
                        ? "bg-secondary text-[#F7F1E6] ring-secondary"
                        : "bg-white/70 text-[#8A7F72] ring-secondary/10"
                  }`}
                >
                  <span className={`font-display text-sm italic ${active ? "text-[#E3C891]" : "text-[#A8854A]"}`}>
                    {s.done ? "✓" : `0${i + 1}`}
                  </span>
                  <span className="hidden sm:inline">{s.label}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 sm:mt-8 sm:gap-8 lg:grid-cols-[400px_minmax(0,1fr)]">
        {/* แถบเลือกเสื้อผ้า — บนมือถืออยู่ใต้พื้นที่ลองใส่ (order-2) ให้เห็นภาพก่อน */}
        <aside className="order-2 flex min-w-0 flex-col rounded-[28px] bg-white/85 p-3 min-[340px]:p-4 shadow-[0_20px_50px_-30px_rgba(59,44,37,0.35)] ring-1 ring-secondary/5 backdrop-blur sm:p-6 lg:order-1 lg:sticky lg:top-6 lg:h-[calc(100vh-48px)] lg:self-start">
          <GarmentPicker
            products={products}
            error={productsError}
            selectedIds={selectedIds}
            onToggle={toggleGarment}
            colorSelection={colorSelection}
            angle={angle}
            disabled={generating}
          />
        </aside>

        <main className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-6 lg:self-start">
          <TryOnCanvas
            subject={pending?.subject ?? subject}
            angle={pending?.angle ?? angle}
            garments={pending?.garments ?? garments}
            onRemove={removeGarment}
            colorSelection={pending?.colorSelection ?? colorSelection}
            onColorChange={changeColor}
            resultUrl={pending || !showResult ? null : resultUrl}
            beforeUrl={pending ? null : beforeUrl}
            resultLabel={showResult ? result?.label : undefined}
            generating={generating}
            choosing={mode === null}
            onPickMode={handleModeChange}
            header={
              mode !== null && (
                <ModelPicker
                  mode={mode}
                  onModeChange={handleModeChange}
                  subject={subject}
                  angle={angle}
                  onSubjectChange={handleSubjectChange}
                  onAngleChange={handleAngleChange}
                  requestedSubject={requestedSubject}
                  disabled={generating}
                />
              )
            }
          />

          <Button
            variant="primary"
            size="lg"
            className="relative mt-5 h-14 w-full overflow-hidden text-[17px] tracking-wide"
            onClick={handleGenerate}
            disabled={!canGenerate}
            loading={generating}
          >
            {canGenerate && (
              <span className="pointer-events-none absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-[#E3C891]/20 to-transparent" />
            )}
            {!generating && <SparkleIcon />}
            {generating ? "กำลังสร้างภาพ..." : resultUrl ? "สร้างภาพใหม่ (AI)" : "สร้างภาพสวมใส่ (AI)"}
          </Button>
          <QuotaNotice userId={user?.id} refreshKey={quotaRefresh} />
          {resultUrl && showResult && !generating && <ResultActions jobId={result!.id} url={resultUrl} label={result?.label} reported={result?.reported} reportable={result?.reportable} />}
          {canSaveLook && (
            <div className="mt-3">
              {savingName === null ? (
                <Button
                  variant="outline"
                  size="md"
                  className="w-full"
                  onClick={() => setSavingName(`ลุค ${looks.length + 1}`)}
                  disabled={alreadySaved}
                >
                  {alreadySaved ? "บันทึกลุคนี้แล้ว" : "บันทึกเป็นลุค/ชุด"}
                </Button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveLook();
                  }}
                  className="grid grid-cols-2 gap-2 min-[400px]:flex min-[400px]:items-center"
                >
                  <input
                    autoFocus
                    value={savingName}
                    onChange={(e) => setSavingName(e.target.value)}
                    maxLength={40}
                    placeholder="ตั้งชื่อลุค"
                    className="col-span-2 h-10 min-w-0 rounded-full border border-[#D9CFC2] bg-white px-4 text-sm text-[#332F29] outline-none focus:border-[#3B2C25] min-[400px]:col-auto min-[400px]:flex-1"
                  />
                  <Button variant="primary" size="md" type="submit" className="w-full min-[400px]:w-auto">
                    บันทึก
                  </Button>
                  <Button
                    variant="outline"
                    size="md"
                    className="w-full min-[400px]:w-auto"
                    onClick={() => setSavingName(null)}
                  >
                    ยกเลิก
                  </Button>
                </form>
              )}
            </div>
          )}
          <p className="mt-3 text-center text-sm text-[#8A7F72]">{notice || hint}</p>
        </main>
      </div>

      {user && (
        <SavedLooks
          looks={looks}
          products={products}
          disabled={generating}
          onApply={applyLook}
          onRemove={(look) =>
            removeTryOn(user.id, look).catch((err: unknown) =>
              setNotice(apiErrorMessage(err, "ลบลุคไม่สำเร็จ กรุณาลองใหม่")),
            )
          }
        />
      )}
    </div>
    </div>
  );
}

const SparkleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="text-[#E3C891]">
    <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" opacity=".7" />
  </svg>
);
