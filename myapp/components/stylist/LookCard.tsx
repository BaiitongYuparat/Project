import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Pressable, Text, View } from "react-native";

import { cardShadow, colors } from "../../constants/theme";
import type { StylistLook, StylistLookItem } from "../../types/stylist";
import { formatPrice } from "../../utils/product";

// พอร์ตจาก frontend/src/pages/User/AIStylist/components (LookCard + lookUtils)

const CATEGORY_LABEL: Record<string, string> = {
  top: "เสื้อ",
  bottom: "กางเกง/กระโปรง",
  dress: "เดรส",
  set: "ชุดเซ็ต",
  accessories: "เครื่องประดับ",
};

export const lookTotal = (look: StylistLook) =>
  look.items.reduce((sum, item) => sum + (item.price ?? 0), 0);

/** key ของลุค — ทั้งชุดไม่ซ้ำกัน (backend ตัดลุคซ้ำแล้ว) */
export const lookKey = (look: StylistLook) =>
  look.items
    .map((item) => item.id)
    .sort()
    .join("-");

type Props = {
  look: StylistLook;
  index: number;
  onTryOn: (productIds: string[]) => void;
  onOpenProduct: (productId: string) => void;
};

export default function LookCard({ look, index, onTryOn, onOpenProduct }: Props) {
  const main = look.items.filter((i) => i.category !== "accessories");
  const accessories = look.items.filter((i) => i.category === "accessories");

  const renderItem = (item: StylistLookItem, small = false) => (
    <Pressable
      key={item.id}
      onPress={() => onOpenProduct(item.id)}
      className={small ? "w-16" : "flex-1"}
    >
      <View
        className="overflow-hidden rounded-2xl bg-[#F3E9DD]"
        style={{ aspectRatio: small ? 1 : 3 / 4 }}
      >
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        ) : null}
      </View>
      {!small && (
        <>
          <Text className="mt-1.5 text-[10px] font-medium uppercase tracking-[2px] text-gold-deep">
            {CATEGORY_LABEL[item.category] ?? item.category}
          </Text>
          <Text numberOfLines={1} className="text-xs font-semibold text-espresso">
            {item.name}
          </Text>
          <Text numberOfLines={1} className="text-[11px] text-[#8A7F72]">
            {item.brand_name}
            {item.price != null ? ` · ${formatPrice(item.price)}` : ""}
          </Text>
        </>
      )}
    </Pressable>
  );

  return (
    <View className="rounded-[28px] border border-espresso/[0.07] bg-white p-4" style={cardShadow}>
      <View className="flex-row items-center">
        <Text className="text-sm italic text-gold-deep">{String(index + 1).padStart(2, "0")}</Text>
        <Text numberOfLines={1} className="ml-2 flex-1 text-base font-semibold text-espresso">
          {look.name}
        </Text>
        {look.source === "ai" && (
          <View className="flex-row items-center rounded-full border border-gold/30 bg-ivory px-2 py-0.5">
            <Ionicons name="sparkles" size={10} color={colors.goldDeep} />
            <Text className="ml-1 text-[10px] font-semibold text-gold-ink">AI</Text>
          </View>
        )}
      </View>

      <View className="mt-3 flex-row gap-3">{main.map((item) => renderItem(item))}</View>

      {accessories.length > 0 && (
        <View className="mt-3 flex-row items-center gap-2">
          <Text className="text-[11px] text-[#8A7F72]">เครื่องประดับ</Text>
          {accessories.map((item) => renderItem(item, true))}
        </View>
      )}

      {!!look.reason && (
        <Text className="mt-3 text-xs leading-5 text-espresso/70">{look.reason}</Text>
      )}

      <View className="mt-4 flex-row items-center justify-between border-t border-[#F0E4D8] pt-3">
        <View>
          <Text className="text-[11px] text-[#8A7F72]">ราคารวม</Text>
          <Text className="text-base font-semibold text-espresso">{formatPrice(lookTotal(look))}</Text>
        </View>
        <Pressable
          onPress={() => onTryOn(look.items.map((i) => i.id))}
          className="flex-row items-center rounded-full bg-espresso px-4 py-2.5 active:opacity-85"
        >
          <Ionicons name="sparkles" size={14} color={colors.goldLight} />
          <Text className="ml-1.5 text-sm font-semibold text-[#F7F1E6]">ลองใส่ชุดนี้</Text>
        </Pressable>
      </View>
    </View>
  );
}
