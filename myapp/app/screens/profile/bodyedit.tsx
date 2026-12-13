import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, View, ScrollView } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useDispatch } from "react-redux";
import BodyFormFields, { type BodyFormValues } from "../../../components/common/BodyFormFields";
import { getBodyData, createBodyData, updateBodyData } from "../../../service/bodrservice";
import { screenHeader } from "../../../constants/theme";
import { setBody } from "../../../store/bodySlice";
import { useAuth } from "../../../components/auth/AuthProvider";
import GenderSelector from "../../../components/common/GenderSelector"
import { getMe, type Gender, updateMe } from "@/service/userservice";
import { ensureConsent } from "../../../service/userconsentservice";

export default function BodyEdit() {
    const router = useRouter();
    const dispatch = useDispatch();

    const [initialData, setInitialData] = useState<any>(null); // ใช้ type BodyData ถ้า export ไว้
    const [bodyId, setBodyId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [gender, setGender] = useState<Gender | "">("")


    const { isLoggedIn, authChecked, requireAuth } = useAuth(); //ดึงสถานะล็อกอิน
    //ถ้าเช็กเสร็จแล้วยังไม่ล็อกอิน ให้ออกจากหน้านี้แล้วเปิด popup เข้าสู่ระบบ
    useEffect(() => {
        if (authChecked && !isLoggedIn) {
            if (router.canGoBack()) router.back();
            else router.replace("/");
            // ล็อกอินสำเร็จแล้วให้กลับมาหน้ากรอกฟอร์ม
            requireAuth(() =>
                router.push({ pathname: "/screens/profile/bodyedit", params: { mode: "edit" } })
            );
        }
    }, [authChecked, isLoggedIn]);

    //โหลดเพศ
    useEffect(() => {
        if (!authChecked || !isLoggedIn) return
        getMe()
            .then((u) => { if (u.gender) setGender(u.gender) })
            .catch((e) => console.log("load user error", e))
    }, [authChecked, isLoggedIn])

    useEffect(() => {
        if (!authChecked || !isLoggedIn) return
        getBodyData()
            .then((list) => {
                if (!list.length) return;
                const latest = [...list].sort(
                    (a, b) =>
                        new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
                )[0];
                setBodyId(latest.id);
                setInitialData(latest);
            })
            .catch((e) => {
                if (e?.response?.status !== 404) console.log("load body error", e);
            })
            .finally(() => setLoading(false));
    }, [authChecked, isLoggedIn]);

    const handleSubmit = async (data: BodyFormValues) => {
        if (!gender) {
            Alert.alert("กรุณาเลือกเพศ", "ต้องเลือกเพศก่อนบันทึก เพื่อใช้ในการวิเคราะห์รูปร่าง")
            return
        }
        // ถอนความยินยอมไว้ → เปิด popup ให้ยินยอมก่อนส่งข้อมูล
        if (!(await ensureConsent("body_data"))) return;
        try {
            setSaving(true);
            const payload = {
                weight: Number(data.weight),
                height: Number(data.height),
                chest: Number(data.chest),
                waist: Number(data.waist),
                hips: Number(data.hips),
            };
            await updateMe({ gender })

            const saved = bodyId
                ? await updateBodyData(payload)
                : await createBodyData(payload);

            dispatch(setBody(saved));
            router.back();
        } catch (e) {
            console.log("Error save body", e);
            Alert.alert("เกิดข้อผิดพลาด", "ไม่สามารถบันทึกข้อมูลได้");
        } finally {
            setSaving(false);
        }
    };

    if (!authChecked || !isLoggedIn || loading) {
        return (
            <View className="flex-1 items-center justify-center bg-cream">
                <ActivityIndicator />
            </View>
        );
    }
    return (
        <>
            <Stack.Screen options={{ ...screenHeader, title: "ข้อมูลร่างกาย" }} />
            <ScrollView
                className="flex-1 bg-cream"
                contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }}
                keyboardShouldPersistTaps="handled"
            >

                <GenderSelector value={gender} onChange={setGender} />

                <BodyFormFields
                    initialData={initialData}
                    submitLabel="บันทึก"
                    isLoading={saving}
                    onSubmit={handleSubmit}
                />
            </ScrollView>
        </>
    );
}