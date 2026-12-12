import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useDispatch, useSelector } from "react-redux";

import { colors } from "../../constants/theme";
import { submitAiReport } from "../../service/aiReportService";
import { getTryOn, listReportableTryOns, type ReportableTryOn } from "../../service/tryonService";
import type { RootState } from "../../store/store";
import { closeAiReport, markTryOnReported } from "../../store/uiSlice";
import { CustomButton } from "./Button";

// พอร์ตจาก frontend/src/components/AIReportModal.tsx
// shopper เลือกภาพที่ผิดพลาด + อธิบายปัญหา → แอดมินตรวจสอบ → อนุมัติแล้วคืนโควตา gen รูป 1 รูป

const errorMessageOf = (err: unknown): string => {
  const data = (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data;
  return data?.error ?? data?.message ?? "ส่งรายงานไม่สำเร็จ กรุณาลองใหม่";
};

function AIReportDialog() {
  const dispatch = useDispatch();
  const presetTryOnId = useSelector((state: RootState) => state.ui.aiReportTryOnId);

  const [pickedId, setPickedId] = useState<string | null>(null);
  const [options, setOptions] = useState<ReportableTryOn[]>([]);
  const [presetImage, setPresetImage] = useState<string | null>(null);
  const [imagesLoading, setImagesLoading] = useState(true);
  const [imagesError, setImagesError] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tryOnId = presetTryOnId ?? pickedId;

  useEffect(() => {
    let cancelled = false;
    const request = presetTryOnId
      ? getTryOn(presetTryOnId).then((job) => {
          if (!cancelled) setPresetImage(job.image_url);
        })
      : listReportableTryOns().then((data) => {
          if (!cancelled) setOptions(data);
        });
    request
      .catch((err) => {
        console.log("Load report images failed:", err);
        if (!cancelled) setImagesError(true);
      })
      .finally(() => {
        if (!cancelled) setImagesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [presetTryOnId]);

  const close = () => {
    if (!submitting) dispatch(closeAiReport());
  };

  const length = message.trim().length;
  const canSubmit = !submitting && !!tryOnId && length >= 10 && length <= 2000;

  const handleSubmit = async () => {
    if (!tryOnId) {
      setError("กรุณาเลือกภาพที่ต้องการรายงาน");
      return;
    }
    if (!canSubmit) {
      setError("กรุณาอธิบายปัญหาอย่างน้อย 10 ตัวอักษร");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitAiReport({ message: message.trim(), page_url: "app://tryon", try_on_log_id: tryOnId });
      dispatch(markTryOnReported(tryOnId));
      setSubmitted(true);
    } catch (err) {
      setError(errorMessageOf(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1"
    >
      <Pressable className="flex-1 justify-end bg-black/50" onPress={close}>
        <Pressable onPress={() => {}} className="max-h-[88%] rounded-t-[28px] bg-cream">
          <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
            {/* Header */}
            <View className="flex-row items-start">
              <View className="h-11 w-11 items-center justify-center rounded-full border border-gold/30 bg-ivory">
                <Ionicons name="alert-circle-outline" size={22} color={colors.goldDeep} />
              </View>
              <View className="ml-3 flex-1">
                <Text className="text-lg font-semibold text-espresso">แจ้งภาพที่ AI สร้างผิดพลาด</Text>
                <Text className="mt-0.5 text-xs text-[#8A7F72]">
                  แอดมินจะตรวจสอบ หากอนุมัติจะคืน 1 เครดิตให้คุณ
                </Text>
              </View>
              <Pressable onPress={close} hitSlop={10} disabled={submitting}>
                <Ionicons name="close" size={22} color="#8A7F72" />
              </Pressable>
            </View>

            {submitted ? (
              <View className="items-center py-8">
                <Ionicons name="checkmark-circle" size={48} color={colors.goldDeep} />
                <Text className="mt-3 text-base font-semibold text-espresso">ส่งรายงานแล้ว</Text>
                <Text className="mt-1 text-center text-sm text-[#8A7F72]">
                  รอแอดมินตรวจสอบ — หากอนุมัติคุณจะได้รับเครดิตคืน 1 เครดิต
                </Text>
                <CustomButton title="ปิดหน้าต่าง" onPress={close} size="sm" className="mt-5 px-8" />
              </View>
            ) : (
              <>
                <Text className="mt-6 text-sm font-semibold text-espresso">ภาพที่ต้องการรายงาน</Text>
                {imagesLoading ? (
                  <ActivityIndicator className="my-6" color={colors.goldDeep} />
                ) : imagesError ? (
                  <Text className="mt-2 text-sm text-red-600">โหลดภาพไม่สำเร็จ กรุณาลองใหม่</Text>
                ) : presetTryOnId ? (
                  presetImage ? (
                    <Image
                      source={{ uri: presetImage }}
                      style={{ width: 120, height: 160, borderRadius: 16, marginTop: 8 }}
                      contentFit="cover"
                    />
                  ) : null
                ) : options.length === 0 ? (
                  <Text className="mt-2 text-sm text-[#8A7F72]">
                    ยังไม่มีภาพของวันนี้ที่รายงานได้ (รายงานได้เฉพาะภาพที่สร้างวันนี้)
                  </Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingTop: 8 }}>
                    {options.map((o) => {
                      const active = pickedId === o.id;
                      return (
                        <Pressable
                          key={o.id}
                          onPress={() => setPickedId(o.id)}
                          className={`overflow-hidden rounded-2xl border-2 ${active ? "border-gold" : "border-transparent"}`}
                        >
                          <Image source={{ uri: o.image_url }} style={{ width: 90, height: 120 }} contentFit="cover" />
                          {active && (
                            <View className="absolute right-1 top-1 h-5 w-5 items-center justify-center rounded-full bg-gold">
                              <Ionicons name="checkmark" size={12} color={colors.espresso} />
                            </View>
                          )}
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}

                <Text className="mt-5 text-sm font-semibold text-espresso">อธิบายปัญหา</Text>
                <TextInput
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  maxLength={2000}
                  placeholder="เช่น แขนผิดรูป ชุดไม่ตรงกับสินค้า สัดส่วนผิดเพี้ยน"
                  placeholderTextColor="#B0A093"
                  textAlignVertical="top"
                  className="mt-2 min-h-[110px] rounded-2xl border border-espresso/15 bg-white p-3 text-sm text-espresso"
                />
                <Text className="mt-1 text-right text-[11px] text-[#8A7F72]">
                  {length}/2000 (อย่างน้อย 10 ตัวอักษร)
                </Text>

                {!!error && <Text className="mt-2 text-sm text-red-600">{error}</Text>}

                <CustomButton
                  title={submitting ? "กำลังส่ง..." : "ส่งรายงาน"}
                  onPress={handleSubmit}
                  disabled={!canSubmit}
                  className="mt-4"
                />
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

/** Modal รายงานภาพ AI — เปิดจากปุ่มใต้ผลลัพธ์ Try-On หรือเมนูตั้งค่า */
export default function AIReportModal() {
  const open = useSelector((state: RootState) => state.ui.isAiReportOpen);
  const dispatch = useDispatch();

  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        dispatch(closeAiReport());
      }}
    >
      {/* mount ใหม่ทุกครั้งที่เปิด → ฟอร์มถูกล้างเอง */}
      {open && <AIReportDialog />}
    </Modal>
  );
}
