import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { cardShadow, colors } from "../../constants/theme";
import type { BodyData } from "../../service/bodrservice";
import { bodyTypeLabel } from "../../utils/bodyType";

const STATS: { key: "height" | "weight" | "chest" | "waist" | "hips"; label: string; unit: string }[] = [
  { key: "height", label: "สูง", unit: "ซม." },
  { key: "weight", label: "หนัก", unit: "กก." },
  { key: "chest", label: "อก", unit: "นิ้ว" },
  { key: "waist", label: "เอว", unit: "นิ้ว" },
  { key: "hips", label: "สะโพก", unit: "นิ้ว" },
];

type Props = {
  body: BodyData | null;
  bodyType?: string;
  onEdit: () => void;
};

/** สรุปสัดส่วน + รูปร่างที่ AI วิเคราะห์ไว้ */
export default function BodySummary({ body, bodyType, onEdit }: Props) {
  if (!body) {
    return (
      <Pressable
        onPress={onEdit}
        className="flex-row items-center rounded-[22px] border border-dashed border-gold/60 bg-ivory p-4 active:opacity-80"
      >
        <Ionicons name="add-circle-outline" size={26} color={colors.goldDeep} />
        <View className="ml-3 flex-1">
          <Text className="text-[15px] font-semibold text-espresso">เพิ่มข้อมูลร่างกาย</Text>
          <Text className="mt-0.5 text-xs text-[#8A7F72]">ให้ AI แนะนำชุดที่เหมาะกับรูปร่างคุณ</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <View className="rounded-[22px] bg-white p-4" style={cardShadow}>
      <View className="flex-row items-center justify-between">
        <View className="mr-3 flex-1">
          <Text className="text-xs text-[#8A7F72]">รูปร่างของคุณ</Text>
          <Text className="mt-0.5 text-base font-semibold text-espresso">
            {bodyType ? bodyTypeLabel(bodyType) : "ยังไม่ได้วิเคราะห์"}
          </Text>
        </View>
        <Pressable
          onPress={onEdit}
          hitSlop={8}
          accessibilityRole="button"
          className="rounded-full border border-gold/40 bg-ivory px-4 py-2 active:opacity-70"
        >
          <Text className="text-xs font-semibold text-gold-ink">แก้ไข</Text>
        </Pressable>
      </View>

      <View className="mt-4 flex-row rounded-2xl bg-ivory py-3">
        {STATS.map((stat, index) => (
          <View
            key={stat.key}
            className={`flex-1 items-center ${index > 0 ? "border-l border-gold/20" : ""}`}
          >
            <Text className="text-[11px] text-[#8A7F72]">{stat.label}</Text>
            <Text className="mt-0.5 text-base font-semibold text-espresso">{body[stat.key] ?? "–"}</Text>
            <Text className="text-[10px] text-[#8A7F72]">{stat.unit}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
