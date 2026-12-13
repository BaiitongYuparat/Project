// โทนสีและเงาที่ใช้ร่วมกันทั้งแอป — อิงตามดีไซน์ฝั่งเว็บ (frontend)
import type { ViewStyle } from "react-native";

export const colors = {
  cream: "#FAF7F4",
  espresso: "#3B2C25",
  espressoDeep: "#2A1F1A",
  gold: "#C9A66B",
  goldDeep: "#A8854A",
  goldLight: "#E3C891",
  goldInk: "#7A5C2E",
  ivory: "#FBF7EF",
  sand: "#F0E2CC",
  text: "#49352D",
  muted: "#947D6D",
};

/** เงาการ์ดขาวบนพื้นครีม — เทียบกับ .pd-card ฝั่งเว็บ */
export const cardShadow: ViewStyle = {
  shadowColor: "#3E2C25",
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.12,
  shadowRadius: 18,
  elevation: 4,
};

/** เงาเข้มสำหรับ header สีน้ำตาล */
export const heroShadow: ViewStyle = {
  shadowColor: "#3B2C25",
  shadowOffset: { width: 0, height: 18 },
  shadowOpacity: 0.35,
  shadowRadius: 24,
  elevation: 8,
};

/** header ของหน้าย่อย (Stack.Screen options) — กลืนกับพื้นครีม */
export const screenHeader = {
  headerShown: true,
  headerStyle: { backgroundColor: colors.cream },
  headerTintColor: colors.espresso,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: "minimal",
} as const;
