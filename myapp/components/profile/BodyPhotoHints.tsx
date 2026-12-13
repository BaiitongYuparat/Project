import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { colors } from "../../constants/theme";
import FormCard from "../common/FormCard";

// สรุปจากเงื่อนไขตรวจรูปใน backend/src/services/bodyImageValidationService.ts (เหมือนฝั่งเว็บ)
const RULES: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: "person-outline", text: "ถ่ายรูปตัวคุณเพียงคนเดียว ไม่ใช้ตุ๊กตา รูปวาด หรือรูปคนอื่น" },
  { icon: "accessibility-outline", text: "ยืนตัวตรงตามธรรมชาติ ไม่นั่ง ย่อตัว เอนตัว หรือกระโดด" },
  { icon: "hand-left-outline", text: "แขนแนบลำตัวพักลงตามธรรมชาติ ไม่จับเอว ไม่ชูต้อน ไม่โพสท่า" },
  {
    icon: "sunny-outline",
    text: "ถ่ายในที่แสงสว่างพอ ภาพไม่มืด ไม่สั่นหรือเบลอ รายละเอียดตัวคุณเห็นชัดแยกจากพื้นหลังได้",
  },
  { icon: "expand-outline", text: "เห็นทั้งตัวตั้งแต่ศีรษะถึงเท้าครบ ไม่โดนขอบภาพตัด" },
];

export default function BodyPhotoHints() {
  return (
    <FormCard
      icon="camera-outline"
      title="วิธีถ่ายรูปให้ผ่านการตรวจสอบ"
      desc="AI จะตรวจรูปทุกมุมก่อนบันทึก"
    >
      <View className="gap-3 rounded-2xl bg-ivory p-4">
        {RULES.map((rule) => (
          <View key={rule.text} className="flex-row items-start">
            <Ionicons name={rule.icon} size={16} color={colors.goldDeep} style={{ marginTop: 2 }} />
            <Text className="ml-3 flex-1 text-[13px] leading-5 text-[#6B5A4E]">{rule.text}</Text>
          </View>
        ))}
      </View>
    </FormCard>
  );
}
