import { Stack, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, View } from "react-native";

import { useAuth } from "../../../components/auth/AuthProvider";
import { CONSENT_ITEMS } from "../../../components/common/userConsent";
import { cardShadow, screenHeader } from "../../../constants/theme";
import { formatConsentDate, useConsents } from "../../../hooks/useConsents";

/** ความเป็นส่วนตัว — ดู/ให้/ถอนความยินยอมหลังสมัครแล้ว */
export default function PrivacyScreen() {
  const router = useRouter();
  const { isLoggedIn, authChecked } = useAuth();
  const { granted, saving, error, change, reload } = useConsents(authChecked && isLoggedIn);

  useEffect(() => {
    if (authChecked && !isLoggedIn) router.replace("/");
  }, [authChecked, isLoggedIn, router]);

  const toggle = (item: (typeof CONSENT_ITEMS)[number], next: boolean) => {
    if (next) {
      change(item.type, true);
      return;
    }
    Alert.alert("ถอนความยินยอม?", item.withdrawEffect, [
      { text: "ยกเลิก", style: "cancel" },
      { text: "ถอนความยินยอม", style: "destructive", onPress: () => change(item.type, false) },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ ...screenHeader, title: "ความเป็นส่วนตัว" }} />
      <ScrollView className="flex-1 bg-cream" contentContainerStyle={{ padding: 16, gap: 16 }}>
        <Text className="text-sm leading-6 text-[#8A7F72]">
          เลือกได้ว่าจะให้ AI ใช้ข้อมูลใดของคุณ เปลี่ยนได้ทุกเมื่อ
        </Text>

        {!granted && !error && <ActivityIndicator />}

        {granted && (
          <View className="rounded-[22px] bg-white" style={cardShadow}>
            {CONSENT_ITEMS.map((item, index) => {
              const grantedAt = granted[item.type];
              return (
                <View key={item.type}>
                  {index > 0 && <View className="mx-4 h-px bg-[#F0E4D8]" />}
                  <View className="flex-row items-start p-4">
                    <View className="mr-3 flex-1">
                      <Text className="text-sm font-semibold text-espresso">{item.title}</Text>
                      <Text className="mt-1 text-xs leading-5 text-[#8A7F72]">{item.desc}</Text>
                      <Text className="mt-2 text-xs text-[#8A7F72]">
                        {grantedAt ? `ยินยอมเมื่อ ${formatConsentDate(grantedAt)}` : "ยังไม่ได้ยินยอม"}
                      </Text>
                    </View>
                    <Switch
                      accessibilityLabel={item.title}
                      value={!!grantedAt}
                      disabled={saving}
                      onValueChange={(next) => toggle(item, next)}
                      trackColor={{ true: "#8B5E3C", false: "#D6CEC7" }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {!!error && (
          <Pressable onPress={reload} disabled={!!granted}>
            <Text className="text-sm text-red-600">
              {error}{!granted && " · แตะเพื่อลองใหม่"}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </>
  );
}
