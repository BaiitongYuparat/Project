import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { useSelector } from "react-redux";

import { useAuth } from "@/components/auth/AuthProvider";
import { colors, heroShadow } from "@/constants/theme";
import type { RootState } from "@/store/store";

/** การ์ดผู้ใช้ — น้ำตาลเข้ม + วงแหวนทอง (โทนเดียวกับ hero หน้า Home) */
export default function UserHeader() {
  const { requireAuth } = useAuth();
  const user = useSelector((state: RootState) => state.user.user);

  // ตัวอักษรแรกของชื่อ/อีเมล ใช้แทนรูปโปรไฟล์
  const initial = (user?.name || user?.email || "?").charAt(0).toUpperCase();

  return (
    <Pressable
      onPress={() => requireAuth()}
      disabled={!!user} // ล็อกอินแล้วตัวการ์ดกดไม่ได้ แค่โชว์ชื่อ
      className="overflow-hidden rounded-[28px] bg-espresso p-6 active:opacity-90"
      style={heroShadow}
    >
      <View
        pointerEvents="none"
        className="absolute -right-16 -top-16 h-56 w-56 rounded-full border border-gold/20"
      />
      <View
        pointerEvents="none"
        className="absolute -right-4 -top-4 h-32 w-32 rounded-full border border-gold/15"
      />

      <View className="flex-row items-center">
        <View className="h-[72px] w-[72px] items-center justify-center rounded-full border border-gold p-1">
          <View className="h-full w-full items-center justify-center rounded-full bg-gold">
            {user ? (
              <Text className="text-2xl font-semibold text-espresso">{initial}</Text>
            ) : (
              <Ionicons name="person" size={26} color={colors.espresso} />
            )}
          </View>
        </View>

        <View className="ml-4 flex-1">
          <Text className="text-xl font-semibold text-[#F7F1E6]" numberOfLines={1}>
            {user ? user.name || "ผู้ใช้" : "ยังไม่ได้เข้าสู่ระบบ"}
          </Text>
          <Text className="mt-1 text-sm text-[#F7F1E6]/70" numberOfLines={user ? 1 : 2}>
            {user ? user.email : "เข้าสู่ระบบเพื่อบันทึกสัดส่วนและลองชุดด้วยรูปของคุณ"}
          </Text>
        </View>
      </View>

      {!user && (
        <View className="mt-5 items-center rounded-full bg-gold py-3">
          <Text className="text-sm font-semibold text-espresso">เข้าสู่ระบบ</Text>
        </View>
      )}
    </Pressable>
  );
}
