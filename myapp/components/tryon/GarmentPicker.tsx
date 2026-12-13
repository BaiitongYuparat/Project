import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSelector } from "react-redux";

import { colors } from "../../constants/theme";
import type { Product } from "../../service/productService";
import type { RootState } from "../../store/store";
import type { TryOnAngle } from "../../store/tryOnSlice";
import { formatPrice } from "../../utils/product";
import { colorOf, garmentImage, hasView, slotOf, type ColorSelection } from "../../utils/tryon";

// พอร์ตจาก frontend/src/components/tryon/GarmentPicker.tsx

type Tab = "top" | "bottom" | "dress" | "set" | "accessory" | "favorite";
type GenderFilter = "ALL" | "MALE" | "FEMALE" | "UNISEX";

const TABS: { value: Tab; label: string }[] = [
  { value: "top", label: "เสื้อ" },
  { value: "bottom", label: "กระโปรง/กางเกง" },
  { value: "dress", label: "เดรส" },
  { value: "set", label: "ชุดเซ็ต" },
  { value: "accessory", label: "เครื่องประดับ" },
  { value: "favorite", label: "ถูกใจ" },
];

const GENDER_FILTERS: { value: GenderFilter; label: string }[] = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "FEMALE", label: "ผู้หญิง" },
  { value: "MALE", label: "ผู้ชาย" },
  { value: "UNISEX", label: "Unisex" },
];

/** แท็บของสินค้า — เดรสกับชุดเซ็ตแยกแท็บ แต่ใช้ช่องบนตัวร่วมกัน (slot "full") */
const tabOf = (product: Product): Exclude<Tab, "favorite"> | null => {
  const category = product.category?.trim().toLowerCase();
  if (category === "dress") return "dress";
  if (category === "set") return "set";
  const slot = slotOf(product.category);
  return slot === "full" ? null : slot;
};

const genderOf = (product: Product): Exclude<GenderFilter, "ALL"> =>
  product.gender === "MALE" || product.gender === "FEMALE" ? product.gender : "UNISEX";

type Props = {
  products: Product[] | null;
  error: string;
  selectedIds: string[];
  onToggle: (product: Product) => void;
  colorSelection: ColorSelection;
  /** แสดงเฉพาะสินค้าที่มีรูปมุมนี้ */
  angle: TryOnAngle;
  /** ระหว่างสร้างภาพ — ดูได้ แต่เลือก/เอาออกไม่ได้ */
  disabled?: boolean;
  /** ความกว้างของการ์ดสินค้า (คำนวณจากหน้าจอ) */
  cardWidth: number;
};

export default function GarmentPicker({
  products,
  error,
  selectedIds,
  onToggle,
  colorSelection,
  angle,
  disabled = false,
  cardWidth,
}: Props) {
  const favorites = useSelector((state: RootState) => state.favorite.ids);
  const [tab, setTab] = useState<Tab>("top");
  const [query, setQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("ALL");

  // สินค้าที่ใช้ได้: หมวดรองรับ + มีรูปมุมที่เลือก
  const usable = useMemo(
    () => (products ?? []).filter((p) => slotOf(p.category) !== null && hasView(p, angle)),
    [products, angle],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return usable.filter(
      (p) =>
        (tab === "favorite" ? favorites.includes(p.id) : tabOf(p) === tab) &&
        (genderFilter === "ALL" || genderOf(p) === genderFilter) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.shop_name ?? p.brand?.brand_name ?? "").toLowerCase().includes(q)),
    );
  }, [usable, tab, favorites, query, genderFilter]);

  // จำนวนชิ้นที่เลือกแล้วในแต่ละหมวด (แสดงบนแท็บ)
  const selectedCount = useMemo(() => {
    const counts: Record<Tab, number> = { top: 0, bottom: 0, dress: 0, set: 0, accessory: 0, favorite: 0 };
    for (const p of usable) {
      if (!selectedIds.includes(p.id)) continue;
      const t = tabOf(p);
      if (t) counts[t]++;
      if (favorites.includes(p.id)) counts.favorite++;
    }
    return counts;
  }, [usable, selectedIds, favorites]);

  const emptyMessage = error
    ? error
    : tab === "favorite" && favorites.length === 0
      ? "ยังไม่มีสินค้าที่ถูกใจ กดหัวใจที่สินค้าในหน้าร้านเพื่อเก็บไว้ที่นี่"
      : query || genderFilter !== "ALL"
        ? "ไม่พบสินค้าที่ตรงกับตัวกรอง"
        : angle === "front"
          ? "ยังไม่มีสินค้าในหมวดนี้"
          : "ไม่มีสินค้าที่มีรูปมุมนี้ในหมวดนี้";

  return (
    <View>
      {/* แท็บหมวด */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map((t) => {
          const active = tab === t.value;
          const count = selectedCount[t.value];
          return (
            <Pressable
              key={t.value}
              onPress={() => setTab(t.value)}
              className={`flex-row items-center rounded-full border px-4 py-2 ${
                active ? "border-espresso bg-espresso" : "border-espresso/10 bg-white"
              }`}
            >
              <Text className={`text-sm ${active ? "font-semibold text-gold-light" : "text-espresso/80"}`}>
                {t.label}
              </Text>
              {count > 0 && (
                <View className="ml-1.5 min-w-5 items-center rounded-full bg-gold px-1.5">
                  <Text className="text-[11px] font-bold leading-5 text-espresso">{count}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* ค้นหา + เพศ */}
      <View className="mt-3 flex-row items-center rounded-full border border-espresso/10 bg-white px-4">
        <Ionicons name="search-outline" size={16} color="#9C8B7E" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="ค้นหาชื่อสินค้าหรือร้าน"
          placeholderTextColor="#B0A093"
          className="ml-2 flex-1 py-2.5 text-sm text-espresso"
        />
        {!!query && (
          <Pressable onPress={() => setQuery("")} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color="#B0A093" />
          </Pressable>
        )}
      </View>
      <View className="mt-2 flex-row gap-2">
        {GENDER_FILTERS.map((g) => {
          const active = genderFilter === g.value;
          return (
            <Pressable
              key={g.value}
              onPress={() => setGenderFilter(g.value)}
              className={`rounded-full border px-3 py-1 ${
                active ? "border-gold bg-ivory" : "border-transparent"
              }`}
            >
              <Text className={`text-xs ${active ? "font-semibold text-gold-ink" : "text-espresso/60"}`}>
                {g.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* รายการสินค้า */}
      {products === null ? (
        <ActivityIndicator className="my-8" color={colors.goldDeep} />
      ) : visible.length === 0 ? (
        <Text className="my-8 text-center text-sm text-[#8A7F72]">{emptyMessage}</Text>
      ) : (
        <View className="mt-3 flex-row flex-wrap" style={{ gap: 10 }}>
          {visible.map((p) => {
            const selected = selectedIds.includes(p.id);
            const image = garmentImage(p, colorOf(p, colorSelection));
            return (
              <Pressable
                key={p.id}
                onPress={() => onToggle(p)}
                disabled={disabled}
                style={{ width: cardWidth }}
                className="active:opacity-80"
              >
                <View
                  className={`overflow-hidden rounded-2xl border-2 bg-[#F3E9DD] ${
                    selected ? "border-gold" : "border-transparent"
                  }`}
                  style={{ aspectRatio: 3 / 4 }}
                >
                  {image ? (
                    <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                  ) : null}
                  {selected && (
                    <View className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-gold">
                      <Ionicons name="checkmark" size={14} color={colors.espresso} />
                    </View>
                  )}
                </View>
                <Text numberOfLines={1} className="mt-1 text-xs font-semibold text-espresso">
                  {p.name}
                </Text>
                <Text className="text-[11px] text-[#8A7F72]">{formatPrice(p.price)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
