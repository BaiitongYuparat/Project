import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { colors } from "../../constants/theme";
import { CustomButton } from "./Button";

type Props = {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** สถานะว่าง / ผิดพลาด โทนทอง (ตาม EmptyState ฝั่งเว็บ) ใช้ซ้ำได้ทุกหน้า */
export default function StateView({
  icon = "sparkles-outline",
  title,
  message,
  actionLabel,
  onAction,
}: Props) {
  return (
    <View className="relative items-center justify-center overflow-hidden rounded-[28px] border border-dashed border-gold/40 bg-white/70 px-6 py-14">
      {/* วงแหวนตกแต่งมุมขวาบน */}
      <View
        pointerEvents="none"
        className="absolute -right-16 -top-16 h-48 w-48 rounded-full border border-gold/15"
      />

      <View className="mb-4 h-16 w-16 items-center justify-center rounded-full border border-gold/30 bg-ivory">
        <Ionicons name={icon} size={28} color={colors.goldDeep} />
      </View>

      <Text className="text-center text-base font-semibold text-espresso">
        {title}
      </Text>

      {!!message && (
        <Text className="mt-1.5 text-center text-sm leading-6 text-espresso/60">
          {message}
        </Text>
      )}

      {actionLabel && onAction && (
        <CustomButton
          title={actionLabel}
          onPress={onAction}
          size="sm"
          className="mt-5 px-6"
        />
      )}
    </View>
  );
}
