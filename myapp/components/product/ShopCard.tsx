import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Linking, Pressable, Text, View } from "react-native";

import { cardShadow, colors } from "../../constants/theme";
import type { ProductDetailBrand } from "../../service/productService";

/** การ์ดร้านค้า — โลโก้ ชื่อร้าน และลิงก์ช่องทางติดต่อ */
export default function ShopCard({ brand }: { brand: ProductDetailBrand }) {
  const links = [
    { key: "store", label: "เว็บไซต์ร้าน", url: brand.store_url },
    { key: "facebook", label: "Facebook", url: brand.facebook_url },
    { key: "instagram", label: "Instagram", url: brand.instagram_url },
    {
      key: "line",
      label: "LINE",
      url: brand.line_id ? `https://line.me/ti/p/~${brand.line_id}` : null,
    },
  ].filter((link): link is typeof link & { url: string } => Boolean(link.url));

  return (
    <View
      className="rounded-[28px] border border-espresso/[0.07] bg-white p-5"
      style={cardShadow}
    >
      <View className="flex-row items-center">
        {brand.logo_url ? (
          <Image
            source={{ uri: brand.logo_url }}
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(201,166,107,0.3)",
            }}
            contentFit="cover"
            accessibilityLabel={`โลโก้ร้าน ${brand.brand_name}`}
          />
        ) : (
          <View className="h-16 w-16 items-center justify-center rounded-2xl border border-gold/30 bg-ivory">
            <Text className="text-3xl italic text-gold-deep">
              {brand.brand_name?.charAt(0)?.toUpperCase() ?? "ร"}
            </Text>
          </View>
        )}

        <View className="ml-4 flex-1">
          <Text numberOfLines={1} className="text-base font-bold text-[#3E2C25]">
            {brand.brand_name}
          </Text>
          <View className="mt-0.5 flex-row items-center">
            <Ionicons name="checkmark-circle" size={13} color={colors.goldDeep} />
            <Text className="ml-1 text-xs font-medium text-gold-deep">
              ร้านค้าที่ผ่านการยืนยันตัวตน
            </Text>
          </View>
        </View>
      </View>

      {links.length > 0 && (
        <View className="mt-5 flex-row flex-wrap gap-2 border-t border-[#F0E4D8] pt-4">
          {links.map((link) => (
            <Pressable
              key={link.key}
              onPress={() => void Linking.openURL(link.url)}
              className="flex-row items-center rounded-full border border-gold/30 bg-ivory px-4 py-2 active:bg-sand"
            >
              <Text className="text-xs font-medium text-gold-ink">
                {link.label}
              </Text>
              <Ionicons
                name="open-outline"
                size={12}
                color={colors.goldDeep}
                style={{ marginLeft: 4 }}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
