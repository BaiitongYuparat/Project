import { Ionicons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import { useState } from "react";
import { Platform, Pressable, Share, Text, View } from "react-native";
import { useDispatch, useSelector } from "react-redux";

import { colors } from "../../constants/theme";
import type { RootState } from "../../store/store";
import { openAiReport } from "../../store/uiSlice";

type Props = {
  /** id งาน try-on */
  jobId: string;
  url: string;
  /** ภาพนี้เคยถูกรายงานแล้ว → ซ่อนปุ่มรายงาน */
  reported?: boolean;
  /** false = รายงานไม่ได้ (ภาพวันก่อน/จาก cache) → ซ่อนปุ่ม */
  reportable?: boolean;
};

/** ปุ่มใต้ภาพผลลัพธ์: แชร์/บันทึกภาพ + รายงานภาพผิดพลาดเพื่อขอโควตาคืน */
export default function ResultActions({ jobId, url, reported, reportable }: Props) {
  const dispatch = useDispatch();
  const reportedNow = useSelector((state: RootState) =>
    state.ui.reportedTryOnIds.includes(jobId),
  );
  const alreadyReported = reported === true || reportedNow;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // iOS: โหลดไฟล์ลงเครื่องก่อน → share sheet มีปุ่ม "บันทึกภาพ"
  // Android: share ได้แค่ข้อความ → แชร์ลิงก์ภาพ
  const share = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (Platform.OS === "ios") {
        const file = new File(Paths.cache, `tryon-${jobId}.png`);
        const downloaded = await File.downloadFileAsync(url, file, { idempotent: true });
        await Share.share({ url: downloaded.uri });
      } else {
        await Share.share({ message: url, title: "ภาพลองเสื้อผ้า" });
      }
    } catch (err) {
      console.log("Share failed:", err);
      setMessage("แชร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="mt-4">
      <Pressable
        onPress={share}
        disabled={busy}
        className={`flex-row items-center justify-center rounded-full border border-espresso/15 bg-white py-3.5 active:bg-ivory ${
          busy ? "opacity-60" : ""
        }`}
      >
        <Ionicons name="share-outline" size={18} color={colors.espresso} />
        <Text className="ml-2 text-sm font-semibold text-espresso">
          {busy ? "กำลังเตรียมภาพ..." : "แชร์ / บันทึกภาพ"}
        </Text>
      </Pressable>

      {alreadyReported ? (
        <Text className="mt-3 text-center text-xs text-[#8A7F72]">ภาพนี้ถูกรายงานแล้ว</Text>
      ) : reportable === false ? null : (
        <Pressable onPress={() => dispatch(openAiReport(jobId))} className="mt-3 active:opacity-60">
          <Text className="text-center text-xs text-[#8A7F72] underline">
            ภาพผิดพลาด/ไม่สมส่วน? รายงานภาพนี้เพื่อขอโควตาคืน
          </Text>
        </Pressable>
      )}

      {!!message && (
        <Text className="mt-2 text-center text-xs text-[#8A7F72]">{message}</Text>
      )}
    </View>
  );
}
