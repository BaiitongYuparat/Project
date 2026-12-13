import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { cardShadow, colors } from "../../constants/theme";

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc?: string;
  children: ReactNode;
};

/** การ์ดขาวมีหัวข้อ + ไอคอนวงกลมทอง — ใช้แบ่งกลุ่มในหน้าฟอร์ม */
export default function FormCard({ icon, title, desc, children }: Props) {
  return (
    <View className="rounded-[22px] bg-white p-4" style={cardShadow}>
      <View className="mb-4 flex-row items-center">
        <View className="h-10 w-10 items-center justify-center rounded-full border border-gold/30 bg-ivory">
          <Ionicons name={icon} size={18} color={colors.goldDeep} />
        </View>
        <View className="ml-3 flex-1">
          <Text className="text-[15px] font-semibold text-espresso">{title}</Text>
          {!!desc && <Text className="mt-0.5 text-xs text-[#8A7F72]">{desc}</Text>}
        </View>
      </View>
      {children}
    </View>
  );
}
