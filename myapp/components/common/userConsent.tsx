import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ConsentType } from "../../service/userconsentservice";

export type ConsentState = Record<ConsentType, boolean>;

// desc ต้องบอกผู้รับข้อมูลให้ครบ — เปลี่ยน/เพิ่มผู้ให้บริการ AI เมื่อไร ต้องแก้ทั้งเว็บและแอป
export const CONSENT_ITEMS: { type: ConsentType; title: string; desc: string; withdrawEffect: string }[] = [
  {
    type: "photo_analysis",
    title: "ใช้รูปภาพเพื่อสวมใส่เสมือนจริง (Virtual Try-On)",
    desc: "ยินยอมให้ส่งรูปถ่ายของฉันให้ผู้ให้บริการ AI ภายนอก ได้แก่ Google Gemini เพื่อตรวจคุณภาพรูป และ Black Forest Labs หรือ fal.ai เพื่อสร้างภาพสวมใส่",
    withdrawEffect: "จะอัปโหลดรูปร่างกายและลองชุดด้วยรูปของตัวเองไม่ได้ แต่ยังลองชุดบนโมเดลได้ตามปกติ",
  },
  {
    type: "body_data",
    title: "ใช้ข้อมูลสรีระเพื่อวิเคราะห์รูปร่างด้วย AI",
    desc: "ยินยอมให้ส่งส่วนสูง น้ำหนัก รอบตัว เพศ และผลวิเคราะห์รูปร่างของฉันให้ Google Gemini ซึ่งเป็นผู้ให้บริการ AI ภายนอก เพื่อวิเคราะห์รูปร่างและแนะนำชุดที่เหมาะ",
    withdrawEffect: "จะแก้ไขสัดส่วน วิเคราะห์รูปร่าง และให้ AI จัดลุคไม่ได้ จนกว่าจะยินยอมอีกครั้ง",
  },
];

type Props = {
  value: ConsentState;
  onChange: (next: ConsentState) => void;
  disabled?: boolean;
};

export default function ConsentSection({ value, onChange, disabled = false }: Props) {
  const allChecked = CONSENT_ITEMS.every((i) => value[i.type]); //เช็คว่าทุกข้อถูกติ๊กหรือยัง every จะได้ true เมื่อทุกตัวเป็น true

  const toggle = (type: ConsentType) =>
    onChange({ ...value, [type]: !value[type] });

  const toggleAll = () =>
    onChange({ body_data: !allChecked, photo_analysis: !allChecked });

  return (
    <View className="rounded-[22px] bg-[#F3E4D9] p-5">
      <View className="mb-4 flex-row items-center justify-between">
        <Text className="text-xl font-bold text-[#3B2A22]">ความยินยอมการใช้ข้อมูล</Text>
        <Pressable onPress={toggleAll} disabled={disabled} className="rounded-full bg-white px-4 py-2">
          <Text className="font-semibold text-[#3B2A22]">
            {allChecked ? "ยกเลิกทั้งหมด" : "ยินยอมทั้งหมด"}
          </Text>
        </Pressable>
      </View>

      {CONSENT_ITEMS.map((item) => {
        const checked = value[item.type];
        return (
          <Pressable
            key={item.type}
            onPress={() => toggle(item.type)}
            disabled={disabled}
            accessibilityRole="checkbox"
            accessibilityState={{ checked, disabled }}
            className="mb-4 flex-row items-start"
          >
            <View
              className={`mr-3 mt-1 h-6 w-6 items-center justify-center rounded-md border-2 ${
                checked ? "border-[#8B5E3C] bg-[#8B5E3C]" : "border-[#8A7F78] bg-white"
              }`}
            >
              {checked && <Ionicons name="checkmark" size={16} color="#fff" />}
            </View>
            <View className="flex-1">
              <Text className="text-base font-bold text-[#3B2A22]">{item.title}</Text>
              <Text className="mt-1 text-base text-[#8A7F78]">{item.desc}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}