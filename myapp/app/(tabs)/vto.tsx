import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";

import { useAuth } from "../../components/auth/AuthProvider";
import GarmentPicker from "../../components/tryon/GarmentPicker";
import ModelPicker from "../../components/tryon/ModelPicker";
import QuotaNotice from "../../components/tryon/QuotaNotice";
import ResultActions from "../../components/tryon/ResultActions";
import SavedLooks from "../../components/tryon/SavedLooks";
import { cardShadow, colors, heroShadow } from "../../constants/theme";
import { getProducts, type Product } from "../../service/productService";
import {
  failedJobMessage,
  getTryOn,
  startTryOn,
  tryOnErrorMessage,
  waitForTryOn,
  type TryOnJob,
} from "../../service/tryonService";
import type { RootState } from "../../store/store";
import {
  addLook,
  consumePending,
  removeLook,
  setAngle,
  setColor,
  setColorSelection,
  setGarments,
  setMode,
  setSubject,
  type SavedLook,
  type TryOnAngle,
  type TryOnSubject,
} from "../../store/tryOnSlice";
import { formatPrice } from "../../utils/product";
import {
  angleLabelOf,
  colorOf,
  CONFLICTS,
  garmentImage,
  hasView,
  randomId,
  signatureOf,
  slotOf,
  type ColorSelection,
} from "../../utils/tryon";

// พอร์ตจาก frontend/src/pages/User/Tryon/index.tsx

type Result = {
  id: string;
  url: string;
  signature: string;
  label: string;
  reported?: boolean;
  reportable?: boolean;
};

type CompareView = "after" | "before";

const NO_LOOKS: SavedLook[] = [];

// แท็บไม่ถูกถอดตอนออกจากระบบ → ผูก key กับผู้ใช้ ให้ภาพผลลัพธ์/งานที่ค้างของคนก่อนหายไปด้วย
export default function TryOnScreen() {
  const userId = useSelector((state: RootState) => state.user.user?.id);
  return <TryOnContent key={userId ?? "guest"} />;
}

function TryOnContent() {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { requireAuth } = useAuth();

  const user = useSelector((state: RootState) => state.user.user);
  const { mode, subject, angle, garmentIds, colorSelection, pendingProductId, pendingLookId } =
    useSelector((state: RootState) => state.tryOn);
  const looks =
    useSelector((state: RootState) => (user ? state.tryOn.looksByUser[user.id] : undefined)) ??
    NO_LOOKS;

  const [products, setProducts] = useState<Product[] | null>(null);
  const [productsError, setProductsError] = useState("");
  const [notice, setNotice] = useState("");
  const [generating, setGenerating] = useState(false);
  const [quotaRefresh, setQuotaRefresh] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [view, setView] = useState<CompareView>("after");
  const [savingName, setSavingName] = useState<string | null>(null);
  const [requestedSubject, setRequestedSubject] = useState<{ key: string; nonce: number } | null>(
    null,
  );
  // สิ่งที่กำลัง gen อยู่ — แสดงตามนี้จนกว่าจะเสร็จ
  const [pending, setPending] = useState<{
    subject: TryOnSubject;
    angle: TryOnAngle;
    garments: Product[];
    colorSelection: ColorSelection;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const generatingRef = useRef(false);

  const loadProducts = useCallback(() => {
    getProducts()
      .then((data) => {
        setProducts(data);
        setProductsError("");
      })
      .catch((err) => {
        console.log("Load products failed:", err);
        setProductsError("โหลดสินค้าไม่สำเร็จ");
        setProducts((prev) => prev ?? []);
      });
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // ออกจากแอป/หน้านี้ถูกถอด → หยุด poll
  useEffect(() => () => abortRef.current?.abort(), []);

  const productById = useMemo(
    () => new Map((products ?? []).map((p) => [p.id, p])),
    [products],
  );

  const garments = useMemo(
    () => garmentIds.map((id) => productById.get(id)).filter((p): p is Product => !!p),
    [garmentIds, productById],
  );

  const items = garments.map((g) => ({ product_id: g.id, color_id: colorOf(g, colorSelection) }));
  const signature = signatureOf(subject?.key ?? "", angle, items);
  const resultUrl = result?.url ?? null;
  const resultStale = !!result && result.signature !== signature;
  const beforeUrl =
    result && subject && result.signature.startsWith(`${subject.key}|${angle}|`)
      ? subject.images[angle] ?? null
      : null;
  const canGenerate = !!subject && garments.length > 0 && !generating;

  const applyDone = (done: TryOnJob, sig: string, label: string) => {
    if (done.status === "SUCCESS" && done.image_url) {
      setResult({
        id: done.id,
        url: done.image_url,
        signature: sig,
        label,
        reported: done.reported,
        reportable: done.reportable,
      });
      setView("after");
    } else {
      setNotice(failedJobMessage(done.error_code));
    }
  };

  const applyLook = (look: SavedLook) => {
    if (generatingRef.current) return;
    const present = look.items.filter((i) => productById.has(i.product_id));
    dispatch(setMode(look.mode));
    dispatch(setAngle(look.angle));
    setRequestedSubject({ key: look.subjectKey, nonce: Date.now() });
    dispatch(setGarments(present.map((i) => i.product_id)));
    dispatch(
      setColorSelection(
        Object.fromEntries(
          present.flatMap((i) => (i.color_id ? [[i.product_id, i.color_id] as const] : [])),
        ),
      ),
    );
    setSavingName(null);
    setNotice(
      present.length < look.items.length
        ? `สินค้า ${look.items.length - present.length} ชิ้นในลุคนี้ไม่มีให้เลือกแล้ว`
        : "",
    );
    const sig = signatureOf(look.subjectKey, look.angle, look.items);
    getTryOn(look.resultId)
      .then((job) => {
        if (job.status === "SUCCESS" && job.image_url) {
          applyDone(job, sig, `${look.subjectName} · ${angleLabelOf(look.angle)}`);
        } else {
          setNotice("ไม่พบภาพของลุคนี้ กดสร้างภาพใหม่ได้เลย");
        }
      })
      .catch(() => setNotice("ไม่พบภาพของลุคนี้ กดสร้างภาพใหม่ได้เลย"));
  };

  // มาจากหน้าอื่น (ลองใส่สินค้า / ลุคจาก AI Stylist / ลุคที่บันทึก) — รอสินค้าโหลดเสร็จก่อน
  useFocusEffect(
    useCallback(() => {
      if (products === null || (!pendingProductId && !pendingLookId)) return;
      if (pendingLookId) {
        const look = looks.find((l) => l.id === pendingLookId);
        if (look) applyLook(look);
      } else {
        setNotice("");
      }
      dispatch(consumePending());
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [products, pendingProductId, pendingLookId]),
  );

  const handleSubjectChange = (next: TryOnSubject | null) => {
    if (!generatingRef.current) dispatch(setSubject(next));
  };

  const handleAngleChange = (next: TryOnAngle) => {
    if (generatingRef.current) return;
    dispatch(setAngle(next));
    // เอาสินค้าที่ไม่มีรูปมุมนี้ออก
    const dropped = garments.filter((g) => !hasView(g, next));
    if (dropped.length > 0) {
      const ids = new Set(dropped.map((g) => g.id));
      dispatch(setGarments(garmentIds.filter((id) => !ids.has(id))));
      setNotice(`เอาออก ${dropped.length} ชิ้นที่ไม่มีรูปมุมนี้: ${dropped.map((g) => g.name).join(", ")}`);
    } else {
      setNotice("");
    }
  };

  const handleModeChange = (next: "model" | "me") => {
    if (generatingRef.current) return;
    if (next === "me" && !requireAuth()) return;
    dispatch(setMode(next));
    handleAngleChange("front");
  };

  const toggleGarment = (product: Product) => {
    if (generatingRef.current) return;
    setNotice("");
    if (garmentIds.includes(product.id)) {
      dispatch(setGarments(garmentIds.filter((id) => id !== product.id)));
      return;
    }
    // ช่องชนกัน: เดรส/ชุดเซ็ต แทนเสื้อ+กางเกง และกลับกัน
    const slot = slotOf(product.category);
    const blocked = slot ? CONFLICTS[slot] : [];
    const kept = garmentIds.filter((id) => {
      const other = productById.get(id);
      const otherSlot = other ? slotOf(other.category) : null;
      return !otherSlot || !blocked.includes(otherSlot);
    });
    dispatch(setGarments([...kept, product.id]));
  };

  const removeGarment = (productId: string) => {
    if (generatingRef.current) return;
    dispatch(setGarments(garmentIds.filter((id) => id !== productId)));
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
        source:
          subject.key === "me"
            ? { type: "body" }
            : { type: "model", model_id: subject.key.replace(/^model:/, "") },
        items: items.map(({ product_id, color_id }) =>
          color_id ? { product_id, color_id } : { product_id },
        ),
        // กดซ้ำตอนมีผลของชุดนี้อยู่แล้ว = ขอภาพใหม่
        regenerate: !!resultUrl,
      });
      // ผลเดิมจาก cache ตอบ SUCCESS ทันที ไม่ต้อง poll
      const done =
        job.status === "SUCCESS"
          ? await getTryOn(job.id)
          : await waitForTryOn(job.id, controller.signal);
      applyDone(done, signature, label);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.log("Try-on failed:", err);
      setNotice(tryOnErrorMessage(err));
    } finally {
      setQuotaRefresh((n) => n + 1);
      if (abortRef.current === controller) {
        generatingRef.current = false;
        setPending(null);
        setGenerating(false);
      }
    }
  };

  const alreadySaved = !!result && looks.some((l) => l.resultId === result.id);
  const canSaveLook = !!user && !!mode && !!subject && !!result && !resultStale && !generating;

  const handleSaveLook = () => {
    if (!canSaveLook || !user || !mode || !subject || !result || savingName === null) return;
    dispatch(
      addLook({
        userId: user.id,
        look: {
          id: randomId(),
          name: savingName.trim() || `ลุค ${looks.length + 1}`,
          created_at: new Date().toISOString(),
          mode,
          subjectKey: subject.key,
          subjectName: subject.name,
          angle,
          items,
          resultId: result.id,
        },
      }),
    );
    setSavingName(null);
    setNotice("บันทึกลุคแล้ว");
  };

  const hint = generating
    ? "กำลังสร้างภาพ อาจใช้เวลาสักครู่"
    : !subject
      ? "เลือกโมเดลหรือใช้รูปของคุณเพื่อเริ่ม"
      : garments.length === 0
        ? "เลือกสินค้าอย่างน้อย 1 ชิ้นเพื่อเริ่ม"
        : resultStale
          ? "ตัวเลือกเปลี่ยนแล้ว กดสร้างภาพใหม่เพื่ออัปเดตภาพ"
          : `พร้อมสร้างภาพ ${garments.length} ชิ้น`;

  const steps = [
    { label: "เลือกผู้ลอง", done: !!subject },
    { label: "เลือกเสื้อผ้า", done: garments.length > 0 },
    { label: "สร้างภาพ AI", done: !!resultUrl && !resultStale },
  ];
  const currentStep = steps.findIndex((s) => !s.done);

  // สิ่งที่แสดงบนพื้นที่ลองใส่
  const shownSubject = pending?.subject ?? subject;
  const shownAngle = pending?.angle ?? angle;
  const shownGarments = pending?.garments ?? garments;
  const shownColors = pending?.colorSelection ?? colorSelection;
  const canCompare = !!resultUrl && !!beforeUrl && !generating;
  const showBefore = canCompare && view === "before";
  const canvasImage = pending
    ? shownSubject?.images[shownAngle] ?? null
    : showBefore
      ? beforeUrl
      : resultUrl ?? shownSubject?.images[shownAngle] ?? null;
  const caption = showBefore
    ? `ก่อน · ${shownSubject?.name ?? ""} · ${angleLabelOf(shownAngle)}`
    : resultUrl && !pending
      ? `${result?.label ?? ""} · ภาพจาก AI`
      : shownSubject
        ? `${shownSubject.name} · ${angleLabelOf(shownAngle)}`
        : "";

  const canvasWidth = width - 32;
  const pickerCardWidth = (width - 32 - 40 - 20) / 3;

  return (
    <ScrollView
      className="flex-1 bg-cream"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      {/* หัวเรื่อง */}
      <Text className="text-xs font-medium uppercase tracking-[4px] text-gold-deep">
        AI Virtual Fitting
      </Text>
      <Text className="mt-2 text-3xl font-semibold text-espresso">
        Try-On <Text className="font-normal italic text-gold-deep">Studio</Text>
      </Text>
      <Text className="mt-1 text-sm leading-6 text-[#8A7F72]">
        มิกซ์แอนด์แมตช์ได้หลายชิ้นพร้อมกัน แล้วให้ AI สร้างภาพสวมใส่บนโมเดลหรือรูปของคุณเอง
      </Text>

      {/* ขั้นตอน */}
      <View className="mt-4 flex-row items-center">
        {steps.map((s, i) => {
          const active = i === currentStep;
          return (
            <View key={s.label} className="flex-row items-center">
              {i > 0 && (
                <View className={`mx-1.5 h-px w-4 ${steps[i - 1].done ? "bg-gold" : "bg-espresso/15"}`} />
              )}
              <View
                className={`flex-row items-center rounded-full border px-2.5 py-1 ${
                  s.done
                    ? "border-gold/40 bg-ivory"
                    : active
                      ? "border-espresso bg-espresso"
                      : "border-espresso/10 bg-white/70"
                }`}
              >
                <Text className={`text-xs italic ${active ? "text-gold-light" : "text-gold-deep"}`}>
                  {s.done ? "✓" : `0${i + 1}`}
                </Text>
                <Text
                  className={`ml-1 text-[11px] font-medium ${
                    s.done ? "text-gold-ink" : active ? "text-[#F7F1E6]" : "text-[#8A7F72]"
                  }`}
                >
                  {s.label}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* พื้นที่ลองใส่ */}
      <View className="mt-5 rounded-[28px] bg-[#F3E9DD] p-4" style={cardShadow}>
        {mode === null ? (
          <View className="items-center py-6">
            <Text className="text-base font-semibold text-espresso">เริ่มจากเลือกผู้ลองใส่</Text>
            <Text className="mt-1 text-center text-xs text-[#8A7F72]">
              ลองบนโมเดลของระบบ หรือบนรูปร่างจริงของคุณ
            </Text>
            <View className="mt-5 w-full gap-3">
              {(
                [
                  { value: "model", title: "เลือกโมเดล", desc: "ลองบนโมเดลของระบบ", icon: "people-outline" },
                  { value: "me", title: "รูปของฉัน", desc: "ลองบนรูปร่างจริงของคุณ", icon: "person-outline" },
                ] as const
              ).map((m) => (
                <Pressable
                  key={m.value}
                  onPress={() => handleModeChange(m.value)}
                  className="flex-row items-center rounded-2xl bg-white p-4 active:opacity-80"
                >
                  <View className="h-11 w-11 items-center justify-center rounded-full border border-gold/30 bg-ivory">
                    <Ionicons name={m.icon} size={22} color={colors.goldDeep} />
                  </View>
                  <View className="ml-3 flex-1">
                    <Text className="text-sm font-semibold text-espresso">{m.title}</Text>
                    <Text className="text-xs text-[#8A7F72]">{m.desc}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#B0A093" />
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <>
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

            {/* ภาพ */}
            <View
              className="mt-4 items-center justify-center overflow-hidden rounded-3xl bg-white"
              style={{ width: canvasWidth - 32, aspectRatio: 3 / 4 }}
            >
              {canvasImage ? (
                <Image
                  source={{ uri: canvasImage }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="contain"
                  transition={200}
                />
              ) : (
                <Ionicons name="body-outline" size={48} color="#C9B8A8" />
              )}

              {generating && (
                <View className="absolute inset-0 items-center justify-center bg-espresso/50">
                  <ActivityIndicator size="large" color={colors.goldLight} />
                  <Text className="mt-3 text-sm font-semibold text-[#F7F1E6]">
                    AI กำลังสร้างภาพ...
                  </Text>
                </View>
              )}

              {canCompare && (
                <View className="absolute right-3 top-3 flex-row rounded-full bg-white/90 p-1">
                  {(["after", "before"] as const).map((v) => (
                    <Pressable
                      key={v}
                      onPress={() => setView(v)}
                      className={`rounded-full px-3 py-1 ${view === v ? "bg-espresso" : ""}`}
                    >
                      <Text className={`text-xs font-semibold ${view === v ? "text-white" : "text-espresso"}`}>
                        {v === "after" ? "หลัง" : "ก่อน"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
            {!!caption && (
              <Text className="mt-2 text-center text-xs text-[#8A7F72]">{caption}</Text>
            )}
          </>
        )}

        {/* ชิ้นที่เลือก + สี */}
        {shownGarments.length > 0 && (
          <View className="mt-4 gap-2">
            <Text className="text-xs font-semibold text-espresso/70">
              ชุดที่เลือก · {shownGarments.length} ชิ้น
            </Text>
            {shownGarments.map((g) => {
              const colorId = colorOf(g, shownColors);
              const image = garmentImage(g, colorId);
              return (
                <View key={g.id} className="flex-row items-center rounded-2xl bg-white p-2">
                  <View className="h-14 w-11 overflow-hidden rounded-xl bg-[#F3E9DD]">
                    {image && (
                      <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                    )}
                  </View>
                  <View className="ml-3 flex-1">
                    <Text numberOfLines={1} className="text-sm font-semibold text-espresso">
                      {g.name}
                    </Text>
                    <Text className="text-xs text-[#8A7F72]">{formatPrice(g.price)}</Text>
                    {(g.colors?.length ?? 0) > 1 && (
                      <View className="mt-1 flex-row gap-1.5">
                        {g.colors!.map((c) => (
                          <Pressable
                            key={c.id}
                            disabled={generating}
                            onPress={() => dispatch(setColor({ productId: g.id, colorId: c.id }))}
                            accessibilityLabel={`เลือกสี${c.name}`}
                            className={`h-5 w-5 items-center justify-center rounded-full border-2 ${
                              c.id === colorId ? "border-gold" : "border-transparent"
                            }`}
                          >
                            <View
                              className="h-3.5 w-3.5 rounded-full border border-espresso/10"
                              style={{ backgroundColor: c.hex ?? "#EFE3D6" }}
                            />
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                  <Pressable
                    onPress={() => removeGarment(g.id)}
                    disabled={generating}
                    hitSlop={8}
                    className="p-2"
                  >
                    <Ionicons name="close" size={18} color="#9C8B7E" />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* ปุ่มสร้างภาพ */}
      <Pressable
        onPress={handleGenerate}
        disabled={!canGenerate}
        className={`mt-5 h-14 flex-row items-center justify-center rounded-full bg-espresso ${
          canGenerate ? "active:opacity-85" : "opacity-50"
        }`}
        style={canGenerate ? heroShadow : undefined}
      >
        {generating ? (
          <ActivityIndicator color={colors.goldLight} />
        ) : (
          <Ionicons name="sparkles" size={18} color={colors.goldLight} />
        )}
        <Text className="ml-2 text-base font-semibold text-[#F7F1E6]">
          {generating ? "กำลังสร้างภาพ..." : resultUrl ? "สร้างภาพใหม่ (AI)" : "สร้างภาพสวมใส่ (AI)"}
        </Text>
      </Pressable>

      <QuotaNotice userId={user?.id} refreshKey={quotaRefresh} />

      {resultUrl && !generating && result && (
        <ResultActions
          jobId={result.id}
          url={resultUrl}
          reported={result.reported}
          reportable={result.reportable}
        />
      )}

      {canSaveLook && (
        <View className="mt-3">
          {savingName === null ? (
            <Pressable
              onPress={() => setSavingName(`ลุค ${looks.length + 1}`)}
              disabled={alreadySaved}
              className={`flex-row items-center justify-center rounded-full border border-gold/40 bg-ivory py-3.5 ${
                alreadySaved ? "opacity-60" : "active:bg-sand"
              }`}
            >
              <Ionicons
                name={alreadySaved ? "bookmark" : "bookmark-outline"}
                size={16}
                color={colors.goldDeep}
              />
              <Text className="ml-2 text-sm font-semibold text-gold-ink">
                {alreadySaved ? "บันทึกลุคนี้แล้ว" : "บันทึกเป็นลุค/ชุด"}
              </Text>
            </Pressable>
          ) : (
            <View className="flex-row items-center gap-2">
              <TextInput
                autoFocus
                value={savingName}
                onChangeText={setSavingName}
                maxLength={40}
                placeholder="ตั้งชื่อลุค"
                placeholderTextColor="#B0A093"
                onSubmitEditing={handleSaveLook}
                className="flex-1 rounded-full border border-espresso/15 bg-white px-4 py-2.5 text-sm text-espresso"
              />
              <Pressable onPress={handleSaveLook} className="rounded-full bg-espresso px-4 py-2.5">
                <Text className="text-sm font-semibold text-white">บันทึก</Text>
              </Pressable>
              <Pressable onPress={() => setSavingName(null)} className="px-2 py-2.5">
                <Text className="text-sm text-[#8A7F72]">ยกเลิก</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      <Text className="mt-3 text-center text-sm text-[#8A7F72]">{notice || hint}</Text>

      {/* เลือกเสื้อผ้า */}
      <View className="mt-6 rounded-[28px] bg-white/90 p-5" style={cardShadow}>
        <View className="mb-3 flex-row items-center">
          <View className="mr-3 h-5 w-1 rounded-full bg-gold" />
          <Text className="text-lg font-semibold text-espresso">เลือกเสื้อผ้า</Text>
          {productsError ? (
            <Pressable onPress={loadProducts} className="ml-auto">
              <Text className="text-xs font-semibold text-gold-deep underline">ลองใหม่</Text>
            </Pressable>
          ) : null}
        </View>
        <GarmentPicker
          products={products}
          error={productsError}
          selectedIds={garmentIds}
          onToggle={toggleGarment}
          colorSelection={colorSelection}
          angle={angle}
          disabled={generating}
          cardWidth={pickerCardWidth}
        />
      </View>

      {user && (
        <SavedLooks
          looks={looks}
          products={products}
          disabled={generating}
          onApply={applyLook}
          onRemove={(look) => dispatch(removeLook({ userId: user.id, lookId: look.id }))}
        />
      )}
    </ScrollView>
  );
}
