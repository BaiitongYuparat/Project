import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";

import type { Product } from "../../service/productService";
import type { SavedLook } from "../../store/tryOnSlice";
import { angleLabelOf, garmentImage } from "../../utils/tryon";

type Props = {
  looks: SavedLook[];
  products: Product[] | null;
  disabled?: boolean;
  onApply: (look: SavedLook) => void;
  onRemove: (look: SavedLook) => void;
};

/** ลุคที่บันทึกไว้ — แตะเพื่อเปิดลุคนั้นอีกครั้ง */
export default function SavedLooks({ looks, products, disabled = false, onApply, onRemove }: Props) {
  if (looks.length === 0) return null;

  const productById = new Map((products ?? []).map((p) => [p.id, p]));

  const confirmRemove = (look: SavedLook) =>
    Alert.alert("ลบลุคนี้?", look.name, [
      { text: "ยกเลิก", style: "cancel" },
      { text: "ลบ", style: "destructive", onPress: () => onRemove(look) },
    ]);

  return (
    <View className="mt-8">
      <View className="mb-3 flex-row items-center">
        <View className="mr-3 h-5 w-1 rounded-full bg-gold" />
        <Text className="text-lg font-semibold text-espresso">ลุคที่บันทึกไว้</Text>
        <Text className="ml-2 text-xs text-[#8A7F72]">{looks.length}</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {looks.map((look) => {
          const thumbs = look.items
            .map((i) => {
              const p = productById.get(i.product_id);
              return p ? garmentImage(p, i.color_id) : null;
            })
            .filter((u): u is string => !!u)
            .slice(0, 3);

          return (
            <Pressable
              key={look.id}
              onPress={() => onApply(look)}
              onLongPress={() => confirmRemove(look)}
              disabled={disabled}
              className="w-40 rounded-2xl border border-espresso/[0.07] bg-white p-2 active:opacity-80"
            >
              <View className="h-24 flex-row gap-1 overflow-hidden rounded-xl bg-[#F3E9DD]">
                {thumbs.map((uri) => (
                  <Image key={uri} source={{ uri }} style={{ flex: 1 }} contentFit="cover" />
                ))}
              </View>
              <View className="mt-2 flex-row items-start">
                <View className="flex-1">
                  <Text numberOfLines={1} className="text-sm font-semibold text-espresso">
                    {look.name}
                  </Text>
                  <Text numberOfLines={1} className="text-[11px] text-[#8A7F72]">
                    {look.subjectName} · {angleLabelOf(look.angle)} · {look.items.length} ชิ้น
                  </Text>
                </View>
                <Pressable onPress={() => confirmRemove(look)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={15} color="#B0A093" />
                </Pressable>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
