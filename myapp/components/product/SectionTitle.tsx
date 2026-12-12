import { Text, View } from "react-native";

type Props = {
  children: string;
  subtitle?: string;
};

/** หัวข้อ section ในหน้ารายละเอียดสินค้า — แถบทองด้านซ้าย + เส้นบาง + คำอธิบายเสริม */
export default function SectionTitle({ children, subtitle }: Props) {
  return (
    <View className="mb-3">
      <View className="flex-row items-center">
        <View className="mr-3 h-5 w-1 rounded-full bg-gold" />
        <Text className="text-lg font-semibold tracking-tight text-[#3E2C25]">
          {children}
        </Text>
        <View className="ml-3 h-px flex-1 bg-espresso/10" />
      </View>
      {subtitle ? (
        <Text className="mt-1 pl-4 text-xs text-[#947D6D]">{subtitle}</Text>
      ) : null}
    </View>
  );
}
