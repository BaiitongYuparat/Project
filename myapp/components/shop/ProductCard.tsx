import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { cardShadow, colors } from "../../constants/theme";
import type { Product } from "../../service/productService";
import { categoryLabel, formatPrice, normalizeCategory } from "../../utils/product";

type Props = {
  product: Product;
  isFavorite: boolean;
  onPress: () => void;
  onToggleFavorite: () => void;
  onTryOn: () => void;
};

// ป้ายเพศตามค่าจริงจาก DB — ยังไม่ระบุ (null) ไม่แสดงป้าย (เหมือนฝั่งเว็บ)
const GENDER_BADGE: Record<string, string> = {
  MALE: "ชาย",
  FEMALE: "หญิง",
  UNISEX: "Unisex",
};

export default function ProductCard({
  product,
  isFavorite,
  onPress,
  onToggleFavorite,
  onTryOn,
}: Props) {
  const image = product.images[0]?.image_url;
  const genderBadge = product.gender ? GENDER_BADGE[product.gender] : undefined;
  const category = categoryLabel(normalizeCategory(product.category));

  return (
    // ห้ามใส่ flex-1 — ในกริด FlatList ที่แม่ไม่มีความสูง การ์ดจะสูง 0 แล้วแถวซ้อนทับกัน
    <Pressable onPress={onPress} className="active:opacity-90">
      <View
        className="rounded-[22px] border border-espresso/[0.07] bg-white p-2"
        style={cardShadow}
      >
        {/* รูปสินค้า */}
        <View className="aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[#F3E9DD]">
          {image ? (
            <Image
              source={{ uri: image }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View className="h-full w-full items-center justify-center">
              <Ionicons name="image-outline" size={26} color="#B9A897" />
              {!!category && (
                <Text className="mt-1 text-xs text-[#947D6D]">{category}</Text>
              )}
            </View>
          )}

          {genderBadge && (
            <View className="absolute left-2 top-2 rounded-full bg-white/85 px-2.5 py-1">
              <Text className="text-[11px] font-medium text-[#503C32]">
                {genderBadge}
              </Text>
            </View>
          )}

          <Pressable
            onPress={onToggleFavorite}
            hitSlop={8}
            accessibilityLabel="เพิ่มหรือลบรายการโปรด"
            className="absolute right-2 top-2 h-8 w-8 items-center justify-center rounded-full bg-white/85 active:opacity-70"
          >
            <Ionicons
              name={isFavorite ? "heart" : "heart-outline"}
              size={18}
              color={isFavorite ? "#C2645A" : colors.text}
            />
          </Pressable>
        </View>

        {/* ข้อมูลสินค้า */}
        <View className="px-1 pb-1 pt-2.5">
          {!!category && !!image && (
            <Text className="mb-0.5 text-[10px] font-medium uppercase tracking-[2px] text-gold-deep">
              {category}
            </Text>
          )}

          <Text
            numberOfLines={1}
            className="text-sm font-semibold text-[#49352D]"
          >
            {product.name}
          </Text>

          <Text numberOfLines={1} className="mt-0.5 text-xs text-[#9A8577]">
            {product.brand?.brand_name ?? ""}
          </Text>

          <View className="mt-2 flex-row items-center justify-between">
            <Text className="text-[15px] font-semibold text-[#49352D]">
              {formatPrice(product.price)}
            </Text>

            <Pressable
              onPress={onTryOn}
              hitSlop={6}
              className="rounded-full bg-espresso px-3 py-1.5 active:opacity-80"
            >
              <Text className="text-[11px] font-semibold text-[#F7F1E6]">
                ลองใส่
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Pressable>
  );
}
