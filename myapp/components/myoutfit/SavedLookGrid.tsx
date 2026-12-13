import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Alert, Pressable, Text, View } from "react-native";

import { cardShadow } from "../../constants/theme";
import type { Product } from "../../service/productService";
import type { SavedLook } from "../../store/tryOnSlice";
import { angleLabelOf, garmentImage } from "../../utils/tryon";
import StateView from "../common/StateView";

type Props = {
  looks: SavedLook[];
  products: Product[];
  cardWidth: number;
  onApply: (look: SavedLook) => void;
  onRemove: (look: SavedLook) => void;
  onStartTryOn: () => void;
};

/** ลุคที่บันทึกไว้จากหน้า Try-On — แตะเพื่อเปิดลุคนั้นในหน้า Try-On */
export default function SavedLookGrid({ looks, products, cardWidth, onApply, onRemove, onStartTryOn }: Props) {
  if (looks.length === 0) {
    return (
      <StateView
        icon="layers-outline"
        title="ยังไม่มีลุคที่บันทึกไว้"
        message="สร้างภาพในหน้า Try-On แล้วกด “บันทึกเป็นลุค/ชุด”"
        actionLabel="เริ่มลองชุด"
        onAction={onStartTryOn}
      />
    );
  }

  const productById = new Map(products.map((p) => [p.id, p]));

  const confirmRemove = (look: SavedLook) =>
    Alert.alert("ลบลุคนี้?", look.name, [
      { text: "ยกเลิก", style: "cancel" },
      { text: "ลบ", style: "destructive", onPress: () => onRemove(look) },
    ]);

  return (
    <View className="flex-row flex-wrap" style={{ gap: 12 }}>
      {looks.map((look) => {
        const thumbs = look.items
          .map((i) => {
            const p = productById.get(i.product_id);
            return p ? garmentImage(p, i.color_id) : null;
          })
          .filter((u): u is string => !!u)
          .slice(0, 4);

        return (
          <Pressable
            key={look.id}
            onPress={() => onApply(look)}
            onLongPress={() => confirmRemove(look)}
            style={[{ width: cardWidth }, cardShadow]}
            className="rounded-[22px] border border-espresso/[0.07] bg-white p-2 active:opacity-90"
          >
            <View className="flex-row flex-wrap overflow-hidden rounded-2xl bg-[#F3E9DD]" style={{ aspectRatio: 1 }}>
              {thumbs.map((uri) => (
                <Image
                  key={uri}
                  source={{ uri }}
                  style={{ width: thumbs.length > 1 ? "50%" : "100%", height: thumbs.length > 2 ? "50%" : "100%" }}
                  contentFit="cover"
                />
              ))}
            </View>
            <View className="mt-2 flex-row items-start px-1">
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
    </View>
  );
}
