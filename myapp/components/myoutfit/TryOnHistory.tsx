import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSelector } from "react-redux";

import { listTryOns, type TryOnJob } from "../../service/tryonService";
import type { RootState } from "../../store/store";
import { angleLabelOf } from "../../utils/tryon";
import StateView from "../common/StateView";
import ResultActions from "../tryon/ResultActions";

// พอร์ตจาก frontend/src/components/myoutfit/TryOnHistory.tsx

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });

type Props = {
  /** ความกว้างของภาพแต่ละใบ (2 คอลัมน์) */
  cardWidth: number;
  /** เปลี่ยนค่าเพื่อโหลดใหม่ (ดึงรีเฟรช) */
  reloadKey?: number;
  onStartTryOn: () => void;
};

/** ประวัติภาพที่เคยสร้างจาก Virtual Try-On (ล่าสุด 20 รายการ) */
export default function TryOnHistory({ cardWidth, reloadKey = 0, onStartTryOn }: Props) {
  const insets = useSafeAreaInsets();
  const user = useSelector((state: RootState) => state.user.user);
  const reportOpen = useSelector((state: RootState) => state.ui.isAiReportOpen);
  const [jobs, setJobs] = useState<TryOnJob[] | null>(null);
  const [error, setError] = useState(false);
  const [active, setActive] = useState<TryOnJob | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    listTryOns()
      .then((data) => {
        if (cancelled) return;
        setJobs(data.filter((j) => j.image_url));
        setError(false);
      })
      .catch((err) => {
        console.log("Load try-on history failed:", err);
        if (!cancelled) {
          setError(true);
          setJobs([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  // เปิด popup รายงานภาพ → ซ่อน lightbox ไว้ก่อน (iOS เปิด Modal ซ้อนกันไม่ได้)
  const shown = reportOpen ? null : active;

  if (jobs === null) {
    return (
      <View className="flex-row flex-wrap" style={{ gap: 12 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View
            key={i}
            className="rounded-[22px] bg-[#EFE3D8]"
            style={{ width: cardWidth, aspectRatio: 3 / 4 }}
          />
        ))}
      </View>
    );
  }

  if (jobs.length === 0) {
    return (
      <StateView
        icon="time-outline"
        title={error ? "โหลดประวัติไม่สำเร็จ" : "ยังไม่มีประวัติการลอง"}
        message={error ? "กรุณาลองใหม่อีกครั้ง" : "ภาพที่คุณเคยลองจะเก็บไว้ที่นี่"}
        actionLabel={error ? undefined : "เริ่มลองชุด"}
        onAction={error ? undefined : onStartTryOn}
      />
    );
  }

  return (
    <>
      <View className="flex-row flex-wrap" style={{ gap: 12 }}>
        {jobs.map((job) => (
          <Pressable key={job.id} onPress={() => setActive(job)} style={{ width: cardWidth }} className="active:opacity-80">
            <View
              className="overflow-hidden rounded-[22px] border border-espresso/[0.07] bg-white"
              style={{ aspectRatio: 3 / 4 }}
            >
              <Image
                source={{ uri: job.image_url! }}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                transition={150}
              />
              <View className="absolute right-2 top-2 h-7 w-7 items-center justify-center rounded-full bg-white/85">
                <Ionicons name="expand-outline" size={14} color="#49352D" />
              </View>
            </View>
            <Text className="mt-1.5 text-xs font-medium text-espresso">
              มุม{angleLabelOf(job.view)}
            </Text>
            <Text className="text-[11px] text-[#8A7F72]">{formatDate(job.created_at)}</Text>
          </Pressable>
        ))}
      </View>

      <Modal visible={!!shown} transparent animationType="fade" onRequestClose={() => setActive(null)}>
        <Pressable className="flex-1 bg-black/80" onPress={() => setActive(null)}>
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: "center",
              padding: 20,
              paddingTop: insets.top + 20,
              paddingBottom: insets.bottom + 20,
            }}
          >
            {shown && (
              <Pressable onPress={() => {}} className="rounded-[28px] bg-cream p-4">
                <Image
                  source={{ uri: shown.image_url! }}
                  style={{ width: "100%", aspectRatio: 3 / 4, borderRadius: 20 }}
                  contentFit="contain"
                />
                <Text className="mt-3 text-center text-xs text-[#8A7F72]">
                  มุม{angleLabelOf(shown.view)} · {formatDate(shown.created_at)}
                </Text>
                <ResultActions
                  jobId={shown.id}
                  url={shown.image_url!}
                  reported={shown.reported}
                  reportable={shown.reportable}
                />
                <Pressable onPress={() => setActive(null)} className="mt-3 items-center py-2">
                  <Text className="text-sm font-semibold text-espresso">ปิด</Text>
                </Pressable>
              </Pressable>
            )}
          </ScrollView>
        </Pressable>
      </Modal>
    </>
  );
}
