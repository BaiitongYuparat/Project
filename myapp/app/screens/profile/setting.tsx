import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";

import { useAuth } from "../../../components/auth/AuthProvider";
import { CustomButton } from "../../../components/common/Button";
import { clearSavedLooks } from "../../../components/tryon/LooksPersistence";
import { cardShadow, colors } from "../../../constants/theme";
import { deleteMyAccount } from "../../../service/userservice";
import type { RootState } from "../../../store/store";
import { clearUserData } from "../../../store/tryOnSlice";
import { openAiReport } from "../../../store/uiSlice";

const CONFIRM_TEXT = "ลบบัญชี";

type RowProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc?: string;
  onPress: () => void;
  danger?: boolean;
};

function Row({ icon, title, desc, onPress, danger = false }: RowProps) {
  return (
    <Pressable onPress={onPress} className="flex-row items-center px-4 py-4 active:bg-ivory">
      <View
        className={`h-10 w-10 items-center justify-center rounded-full border ${
          danger ? "border-red-200 bg-red-50" : "border-gold/30 bg-ivory"
        }`}
      >
        <Ionicons name={icon} size={18} color={danger ? "#B91C1C" : colors.goldDeep} />
      </View>
      <View className="ml-3 flex-1">
        <Text className={`text-sm font-semibold ${danger ? "text-red-700" : "text-espresso"}`}>
          {title}
        </Text>
        {!!desc && <Text className="mt-0.5 text-xs text-[#8A7F72]">{desc}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={16} color="#B0A093" />
    </Pressable>
  );
}

/** ตั้งค่า & ช่วยเหลือ — รายงานภาพ AI, ออกจากระบบ, ลบบัญชี (เหมือนเว็บ) */
export default function SettingScreen() {
  const router = useRouter();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const { requireAuth, logout } = useAuth();
  const user = useSelector((state: RootState) => state.user.user);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const closeDelete = () => {
    if (deleting) return;
    setDeleteOpen(false);
    setConfirmText("");
    setDeleteError(null);
  };

  const handleDelete = async () => {
    if (!user) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteMyAccount();
      dispatch(clearUserData(user.id));
      await clearSavedLooks(user.id);
      await logout();
      setDeleteOpen(false);
      router.replace("/(tabs)/home");
      Alert.alert("ลบบัญชีแล้ว", "ลบบัญชีและข้อมูลทั้งหมดของคุณเรียบร้อยแล้ว");
    } catch (err) {
      console.log("Delete account failed:", err);
      setDeleteError("ลบบัญชีไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setDeleting(false);
    }
  };

  const confirmLogout = () =>
    Alert.alert("ออกจากระบบ?", undefined, [
      { text: "ยกเลิก", style: "cancel" },
      {
        text: "ออกจากระบบ",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.back();
        },
      },
    ]);

  return (
    <View className="flex-1 bg-cream" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center px-4 pb-3">
        <Pressable
          onPress={() => router.back()}
          className="h-10 w-10 items-center justify-center rounded-full border border-espresso/10 bg-white"
        >
          <Ionicons name="arrow-back" size={18} color={colors.espresso} />
        </Pressable>
        <Text className="ml-3 text-xl font-semibold text-espresso">ตั้งค่า & ช่วยเหลือ</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }}>
        <View>
          <Text className="mb-2 px-1 text-xs font-medium uppercase tracking-[3px] text-gold-deep">
            ช่วยเหลือ
          </Text>
          <View className="overflow-hidden rounded-[22px] bg-white" style={cardShadow}>
            <Row
              icon="alert-circle-outline"
              title="แจ้งภาพที่ AI สร้างผิดพลาด"
              desc="แอดมินตรวจสอบ หากอนุมัติจะคืน 1 เครดิต"
              onPress={() => {
                if (requireAuth()) dispatch(openAiReport());
              }}
            />
          </View>
        </View>

        {user && (
          <View>
            <Text className="mb-2 px-1 text-xs font-medium uppercase tracking-[3px] text-gold-deep">
              บัญชี
            </Text>
            <View className="overflow-hidden rounded-[22px] bg-white" style={cardShadow}>
              <Row icon="log-out-outline" title="ออกจากระบบ" desc={user.email} onPress={confirmLogout} />
              <View className="mx-4 h-px bg-[#F0E4D8]" />
              <Row
                icon="trash-outline"
                title="ลบบัญชี"
                desc="ลบบัญชีและข้อมูลทั้งหมดของคุณอย่างถาวร"
                onPress={() => setDeleteOpen(true)}
                danger
              />
            </View>
          </View>
        )}
      </ScrollView>

      {/* ยืนยันลบบัญชี — ต้องพิมพ์คำยืนยัน */}
      <Modal visible={deleteOpen} transparent animationType="fade" onRequestClose={closeDelete}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
        >
          <Pressable className="flex-1 items-center justify-center bg-black/50 px-6" onPress={closeDelete}>
            <Pressable onPress={() => {}} className="w-full rounded-3xl bg-cream p-6">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-red-50">
                <Ionicons name="trash-outline" size={22} color="#B91C1C" />
              </View>
              <Text className="mt-4 text-lg font-semibold text-espresso">ลบบัญชีถาวร?</Text>
              <Text className="mt-1 text-sm leading-6 text-[#8A7F72]">
                ข้อมูลร่างกาย รูปภาพ ประวัติการลอง และรายการโปรดทั้งหมดจะถูกลบ และกู้คืนไม่ได้
              </Text>
              <Text className="mt-4 text-sm text-espresso">
                พิมพ์ <Text className="font-bold">{CONFIRM_TEXT}</Text> เพื่อยืนยัน
              </Text>
              <TextInput
                value={confirmText}
                onChangeText={setConfirmText}
                editable={!deleting}
                placeholder={CONFIRM_TEXT}
                placeholderTextColor="#C9B8A8"
                className="mt-2 rounded-xl border border-espresso/15 bg-white px-3 py-2.5 text-sm text-espresso"
              />
              {!!deleteError && <Text className="mt-2 text-sm text-red-600">{deleteError}</Text>}
              <View className="mt-5 flex-row gap-3">
                <CustomButton
                  title="ยกเลิก"
                  onPress={closeDelete}
                  variant="secondary"
                  className="flex-1"
                  disabled={deleting}
                />
                <CustomButton
                  title={deleting ? "กำลังลบ..." : "ลบบัญชี"}
                  onPress={handleDelete}
                  variant="danger"
                  className="flex-1"
                  disabled={deleting || confirmText.trim() !== CONFIRM_TEXT}
                />
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
