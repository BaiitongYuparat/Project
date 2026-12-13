import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { colors } from "../../constants/theme";
import type { Gender } from "../../service/userservice";
import FormCard from "./FormCard";

type Props = {
  value: Gender | "";
  onChange: (value: Gender) => void;
};

const OPTIONS: { label: string; value: Gender; icon: "female" | "male" }[] = [
  { label: "ผู้หญิง", value: "FEMALE", icon: "female" },
  { label: "ผู้ชาย", value: "MALE", icon: "male" },
];

export default function GenderSelector({ value, onChange }: Props) {
  return (
    <FormCard icon="person-outline" title="เพศ" desc="ใช้เลือกวิธีวิเคราะห์รูปร่างให้ตรงกับคุณ">
      <View className="flex-row gap-3">
        {OPTIONS.map((opt) => {
          const selected = value === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChange(opt.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              className={`flex-1 flex-row items-center justify-center rounded-2xl border py-3.5 ${
                selected ? "border-espresso bg-espresso" : "border-gold/25 bg-ivory"
              }`}
            >
              <Ionicons
                name={opt.icon}
                size={16}
                color={selected ? colors.goldLight : colors.goldDeep}
              />
              <Text
                className={`ml-2 text-base font-semibold ${selected ? "text-[#F7F1E6]" : "text-espresso"}`}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </FormCard>
  );
}
