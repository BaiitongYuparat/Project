import { isAxiosError } from "axios";
import { useEffect, useRef, useState } from "react";
import { Modal, Platform, Text, View } from "react-native";

import { registerConsentHost } from "../../service/consentGate";
import { setConsent, type ConsentType } from "../../service/userconsentservice";
import { CustomButton } from "./Button";
import { CONSENT_ITEMS } from "./userConsent";

// iOS เปิด Alert/ตัวเลือกรูปทับตอน Modal กำลังปิดไม่ได้ → รอให้ปิดสนิทก่อนค่อยทำงานต่อ
const DISMISS_MS = Platform.OS === "ios" ? 400 : 0;

/** popup ขอความยินยอมก่อนใช้ฟีเจอร์ — เปิดผ่าน requestConsent() / ensureConsent() */
export default function ConsentModal() {
  const [type, setType] = useState<ConsentType | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const answerRef = useRef<((granted: boolean) => void) | null>(null);

  const finish = (granted: boolean) => {
    const answer = answerRef.current;
    answerRef.current = null;
    setType(null);
    setTimeout(() => answer?.(granted), DISMISS_MS);
  };

  useEffect(() => {
    const unregister = registerConsentHost(
      (next) =>
        new Promise((resolve) => {
          answerRef.current = resolve;
          setError("");
          setType(next);
        }),
    );
    return () => {
      unregister();
      answerRef.current?.(false);
      answerRef.current = null;
    };
  }, []);

  const accept = async () => {
    if (!type || saving) return;
    setSaving(true);
    setError("");
    try {
      await setConsent([{ type, granted: true }]);
      finish(true);
    } catch (err) {
      // session หมดอายุ → interceptor จัดการแล้ว
      if (isAxiosError(err) && err.response?.status === 401) finish(false);
      else setError("บันทึกความยินยอมไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  };

  const item = CONSENT_ITEMS.find((i) => i.type === type);

  return (
    <Modal
      visible={!!item}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!saving) finish(false);
      }}
    >
      <View className="flex-1 items-center justify-center bg-black/50 px-6">
        <View className="w-full rounded-3xl bg-[#FFFDFB] p-6">
          <Text className="text-xl font-bold text-[#3B2A22]">ต้องได้รับความยินยอมก่อน</Text>
          <View className="mt-4 rounded-2xl bg-[#F3E4D9] p-4">
            <Text className="text-base font-bold text-[#3B2A22]">{item?.title}</Text>
            <Text className="mt-1 text-sm leading-6 text-[#8A7F78]">{item?.desc}</Text>
          </View>
          <Text className="mt-3 text-xs text-[#8A7F78]">
            ถอนความยินยอมได้ทุกเมื่อที่โปรไฟล์ › ตั้งค่า & ช่วยเหลือ › ความเป็นส่วนตัว
          </Text>
          {!!error && <Text className="mt-3 text-sm text-red-600">{error}</Text>}
          <View className="mt-5 gap-2">
            <CustomButton
              title={saving ? "กำลังบันทึก..." : "ยินยอมและทำต่อ"}
              onPress={accept}
              disabled={saving}
            />
            <CustomButton
              title="ไม่ยินยอม"
              variant="secondary"
              onPress={() => finish(false)}
              disabled={saving}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
