import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { colors } from "../../constants/theme";

type Props = {
  title: string;
  desc?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  /** แถวแรกของการ์ดไม่ต้องมีเส้นคั่น */
  first?: boolean;
};

export default function ProfileMenuButton({ title, desc, icon, onPress, first = false }: Props) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="active:bg-ivory">
      {!first && <View className="ml-[68px] mr-4 h-px bg-[#F0E4D8]" />}
      <View className="flex-row items-center px-4 py-4">
        <View className="h-10 w-10 items-center justify-center rounded-full border border-gold/30 bg-ivory">
          <Ionicons name={icon} size={18} color={colors.goldDeep} />
        </View>
        <View className="ml-3 flex-1">
          <Text className="text-[15px] font-semibold text-espresso">{title}</Text>
          {!!desc && <Text className="mt-0.5 text-xs text-[#8A7F72]">{desc}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={16} color="#B0A093" />
      </View>
    </Pressable>
  );
}
