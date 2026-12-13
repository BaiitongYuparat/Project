import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";

import { useAuth } from "@/components/auth/AuthProvider";
import BodySummary from "@/components/profile/BodySummary";
import ProfileMenuButton from "@/components/profile/ProfileMenuButton";
import UserHeader from "@/components/profile/UserHeader";
import { cardShadow } from "@/constants/theme";
import { getBodyDataById } from "@/service/bodrservice";
import { getBodyType } from "@/service/bodyTypeService";
import { clearBody, setBody } from "@/store/bodySlice";
import { setBodyType } from "@/store/bodyTypeSlice";
import type { RootState } from "@/store/store";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text className="mb-2 px-1 text-sm font-medium text-gold-deep">{title}</Text>
      {/* เงาอยู่ชั้นนอก — overflow-hidden ตัดเงาทิ้งบน iOS */}
      <View className="rounded-[22px] bg-white" style={cardShadow}>
        <View className="overflow-hidden rounded-[22px]">{children}</View>
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const { requireAuth, logout } = useAuth();
  const user = useSelector((state: RootState) => state.user.user);
  const body = useSelector((state: RootState) => state.body.body);
  const bodyType = useSelector((state: RootState) => state.bodyType.bodyType);
  // รู้แน่แล้วว่ายังไม่มีสัดส่วน (404) — โหลดพลาดด้วยเหตุอื่นไม่ชวนให้กรอกใหม่
  const [noBody, setNoBody] = useState(false);

  // โหลดใหม่ทุกครั้งที่กลับเข้าแท็บ (เผื่อเพิ่งแก้สัดส่วนมา)
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let cancelled = false;

      getBodyDataById()
        .then((data) => {
          if (cancelled) return;
          dispatch(setBody(data));
          setNoBody(false);
        })
        .catch((err) => {
          if (cancelled || err?.response?.status !== 404) return;
          dispatch(clearBody());
          setNoBody(true);
        });
      getBodyType()
        .then((data) => {
          if (!cancelled) dispatch(setBodyType(data));
        })
        .catch(() => undefined); // ยังไม่เคยวิเคราะห์

      return () => {
        cancelled = true;
      };
    }, [user, dispatch]),
  );

  const goEditBody = () =>
    requireAuth(() =>
      router.push({ pathname: "/screens/profile/bodyedit", params: { mode: "edit" } }),
    );

  const confirmLogout = () =>
    Alert.alert("ออกจากระบบ?", undefined, [
      { text: "ยกเลิก", style: "cancel" },
      { text: "ออกจากระบบ", style: "destructive", onPress: logout },
    ]);

  return (
    <ScrollView
      className="flex-1 bg-cream"
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: 40,
        gap: 20,
      }}
    >
      <Text className="text-3xl font-semibold text-espresso">โปรไฟล์</Text>

      <UserHeader />

      {user && (body || noBody) && (
        <BodySummary body={body} bodyType={bodyType?.body_type} onEdit={goEditBody} />
      )}

      <Section title="ข้อมูลของฉัน">
        <ProfileMenuButton
          first
          icon="body-outline"
          title="ข้อมูลร่างกาย"
          desc="เพศ ส่วนสูง น้ำหนัก และสัดส่วน"
          onPress={goEditBody}
        />
        <ProfileMenuButton
          icon="images-outline"
          title="รูปร่างกาย 4 ด้าน"
          desc="ใช้ลองชุดด้วยรูปของคุณเอง"
          onPress={() => requireAuth(() => router.push("/screens/profile/imge"))}
        />
      </Section>

      <Section title="การใช้งาน">
        <ProfileMenuButton
          first
          icon="settings-outline"
          title="ตั้งค่า & ช่วยเหลือ"
          desc="ความเป็นส่วนตัว แจ้งปัญหา และบัญชี"
          onPress={() => router.push("/screens/profile/setting")}
        />
      </Section>

      {user && (
        <Pressable
          onPress={confirmLogout}
          accessibilityRole="button"
          className="items-center rounded-full border border-espresso/15 py-3 active:bg-ivory"
        >
          <Text className="text-sm font-semibold text-espresso">ออกจากระบบ</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}
