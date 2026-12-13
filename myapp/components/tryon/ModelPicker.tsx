import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSelector } from "react-redux";

import { colors } from "../../constants/theme";
import { getBodyDataById } from "../../service/bodrservice";
import { getBodyImages } from "../../service/bodyImageService";
import { getBodyType } from "../../service/bodyTypeService";
import { getModels, type TryOnModel } from "../../service/modelService";
import type { RootState } from "../../store/store";
import {
  TRY_ON_ANGLES,
  type AngleImages,
  type TryOnAngle,
  type TryOnMode,
  type TryOnSubject,
} from "../../store/tryOnSlice";

// พอร์ตจาก frontend/src/components/tryon/ModelPicker.tsx

type Gender = "FEMALE" | "MALE";

const GENDERS: { value: Gender; label: string }[] = [
  { value: "FEMALE", label: "หญิง" },
  { value: "MALE", label: "ชาย" },
];

const MODES = [
  { value: "model", title: "เลือกโมเดล", desc: "โมเดลของระบบ", icon: "people-outline" },
  { value: "me", title: "รูปของฉัน", desc: "รูปร่างจริงของคุณ", icon: "person-outline" },
] as const;

const EMPTY_IMAGES: AngleImages = { front: null, left: null, right: null, back: null };

const joinInfo = (parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(" · ");

export const modelToSubject = (model: TryOnModel): TryOnSubject => ({
  key: `model:${model.id}`,
  name: model.name,
  images: {
    front: model.image_front,
    left: model.image_left,
    right: model.image_right,
    back: model.image_back,
  },
  info: joinInfo([
    model.name,
    model.height != null && `${model.height} ซม.`,
    model.bust != null && `อก ${model.bust}`,
    model.waist != null && `เอว ${model.waist}`,
    model.hips != null && `สะโพก ${model.hips}`,
  ]),
});

type Props = {
  mode: Exclude<TryOnMode, null>;
  onModeChange: (mode: Exclude<TryOnMode, null>) => void;
  subject: TryOnSubject | null;
  angle: TryOnAngle;
  onSubjectChange: (subject: TryOnSubject | null) => void;
  onAngleChange: (angle: TryOnAngle) => void;
  /** สั่งให้เลือกผู้ลองตาม key (ใช้ลุคที่บันทึก) — nonce เปลี่ยน = สั่งใหม่ */
  requestedSubject?: { key: string; nonce: number } | null;
  /** ล็อกการเลือกระหว่าง AI กำลังสร้างภาพ */
  disabled?: boolean;
};

/** แถบเลือกผู้ลอง (โมเดล / รูปของฉัน) + เพศ + มุมมอง */
export default function ModelPicker({
  mode,
  onModeChange,
  subject,
  angle,
  onSubjectChange,
  onAngleChange,
  requestedSubject = null,
  disabled = false,
}: Props) {
  const router = useRouter();
  const user = useSelector((state: RootState) => state.user.user);

  const [chosenGender, setGender] = useState<Gender | null>(null);
  const gender: Gender = chosenGender ?? (user?.gender === "MALE" ? "MALE" : "FEMALE");
  const [models, setModels] = useState<TryOnModel[] | null>(null);
  const [modelsError, setModelsError] = useState("");
  // undefined = ยังไม่ได้โหลด, null = โหลดแล้วแต่ไม่มีรูป — ผูกกับ user id
  const [myPhotosState, setMyPhotosState] = useState<{
    userId: string;
    subject: TryOnSubject | null;
  }>();
  const myPhotos =
    user && myPhotosState?.userId === user.id ? myPhotosState.subject : undefined;

  useEffect(() => {
    getModels()
      .then(setModels)
      .catch((err) => {
        console.log("Load models failed:", err);
        setModelsError("โหลดโมเดลไม่สำเร็จ");
        setModels([]);
      });
  }, []);

  // โหลดรูป 4 มุม + ข้อมูลรูปร่างของผู้ใช้ เมื่อเข้าโหมด "รูปของฉัน"
  // โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ด้วย (แท็บไม่ถูกถอด) — อาจเพิ่งไปอัปโหลด/เปลี่ยนรูปมา
  useFocusEffect(useCallback(() => {
    if (mode !== "me" || !user) return;
    let cancelled = false;

    const load = async () => {
      try {
        const body = await getBodyDataById();
        const [images, bodyType] = await Promise.all([
          body.id ? getBodyImages(body.id) : Promise.resolve([]),
          getBodyType().catch(() => null),
        ]);

        const map: AngleImages = { ...EMPTY_IMAGES };
        images.forEach((img) => {
          const key = img.angle.toLowerCase() as TryOnAngle;
          if (key in map) map[key] = img.s3;
        });
        if (cancelled) return;

        if (!map.front && !map.left && !map.right && !map.back) {
          setMyPhotosState({ userId: user.id, subject: null });
          return;
        }

        setMyPhotosState({
          userId: user.id,
          subject: {
            key: "me",
            name: user.name ?? "ฉัน",
            images: map,
            info: joinInfo([
              user.name,
              body.height != null && `${body.height} ซม.`,
              body.weight != null && `${body.weight} กก.`,
              bodyType?.body_type,
            ]),
          },
        });
      } catch (err: any) {
        if (cancelled) return;
        console.log("Load my photos failed:", err);
        // ยังไม่เคยบันทึกข้อมูลร่างกาย (/body/latest 404) → ถือว่าไม่มีรูป
        // error อื่น (เช่น เน็ตหลุด) → คงรูปที่โหลดไว้แล้ว
        const missing = err?.response?.status === 404;
        setMyPhotosState((prev) =>
          !missing && prev?.userId === user.id ? prev : { userId: user.id, subject: null },
        );
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [mode, user]));

  const genderModels = useMemo(
    () => (models ?? []).filter((m) => m.gender === gender),
    [models, gender],
  );

  // เลือกตัวแรกให้อัตโนมัติ ถ้าตัวที่เลือกอยู่ไม่ตรงโหมด/เพศปัจจุบัน
  useEffect(() => {
    if (disabled) return;
    if (mode === "me") {
      onSubjectChange(myPhotos ?? null);
      return;
    }
    if (models === null) return;
    const stillHere = genderModels.some((m) => `model:${m.id}` === subject?.key);
    if (!stillHere) onSubjectChange(genderModels[0] ? modelToSubject(genderModels[0]) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, genderModels, myPhotos, models, disabled]);

  // ทำตามคำสั่งเลือกผู้ลอง (เปิดลุคที่บันทึกไว้) — ปรับแท็บเพศให้ตรงกับโมเดลนั้นด้วย
  const [appliedNonce, setAppliedNonce] = useState<number | null>(null);
  const requestedModel =
    requestedSubject && models
      ? models.find((m) => `model:${m.id}` === requestedSubject.key) ?? null
      : null;
  if (requestedSubject && appliedNonce !== requestedSubject.nonce && models !== null) {
    setAppliedNonce(requestedSubject.nonce);
    if (requestedModel && (requestedModel.gender === "MALE" || requestedModel.gender === "FEMALE")) {
      setGender(requestedModel.gender);
    }
  }
  useEffect(() => {
    if (requestedModel && requestedSubject && appliedNonce === requestedSubject.nonce) {
      onSubjectChange(modelToSubject(requestedModel));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedNonce]);

  const loadingMe = mode === "me" && !!user && myPhotos === undefined;

  return (
    <View className={disabled ? "opacity-60" : ""} pointerEvents={disabled ? "none" : "auto"}>
      {/* โหมด: เลือกโมเดล | รูปของฉัน */}
      <View className="flex-row gap-3">
        {MODES.map((m) => {
          const active = mode === m.value;
          return (
            <Pressable
              key={m.value}
              onPress={() => onModeChange(m.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className={`flex-1 flex-row items-center rounded-2xl border-2 px-3 py-2.5 ${
                active ? "border-espresso bg-espresso" : "border-white bg-white/80"
              }`}
            >
              <View
                className={`h-9 w-9 items-center justify-center rounded-full ${
                  active ? "bg-white/15" : "bg-[#F0E9DD]"
                }`}
              >
                <Ionicons
                  name={m.icon}
                  size={18}
                  color={active ? colors.goldLight : colors.espresso}
                />
              </View>
              <View className="ml-2 flex-1">
                <Text
                  className={`text-sm font-semibold ${active ? "text-white" : "text-espresso"}`}
                >
                  {m.title}
                </Text>
                <Text
                  numberOfLines={1}
                  className={`text-[11px] ${active ? "text-white/70" : "text-[#8A7F72]"}`}
                >
                  {m.desc}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {mode === "model" ? (
        <View className="mt-4">
          {/* เพศ */}
          <View className="flex-row gap-2">
            {GENDERS.map((g) => {
              const active = gender === g.value;
              return (
                <Pressable
                  key={g.value}
                  onPress={() => {
                    setGender(g.value);
                    onAngleChange("front");
                  }}
                  className={`rounded-full border px-4 py-1.5 ${
                    active ? "border-gold bg-ivory" : "border-espresso/10 bg-white"
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${active ? "text-gold-ink" : "text-espresso/60"}`}
                  >
                    {g.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* รายชื่อโมเดล */}
          {models === null ? (
            <ActivityIndicator className="mt-4" color={colors.goldDeep} />
          ) : genderModels.length === 0 ? (
            <Text className="mt-3 text-xs text-[#8A7F72]">
              {modelsError || "ยังไม่มีโมเดลเพศนี้"}
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingTop: 12 }}
            >
              {genderModels.map((m) => {
                const active = subject?.key === `model:${m.id}`;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => onSubjectChange(modelToSubject(m))}
                    className="items-center"
                  >
                    <View
                      className={`overflow-hidden rounded-2xl border-2 ${
                        active ? "border-gold" : "border-transparent"
                      }`}
                    >
                      <Image
                        source={{ uri: m.image_front }}
                        style={{ width: 56, height: 72 }}
                        contentFit="cover"
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      className={`mt-1 w-16 text-center text-[11px] ${
                        active ? "font-semibold text-espresso" : "text-[#8A7F72]"
                      }`}
                    >
                      {m.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : loadingMe ? (
        <ActivityIndicator className="mt-4" color={colors.goldDeep} />
      ) : !myPhotos ? (
        <View className="mt-4 rounded-2xl border border-dashed border-gold/40 bg-white/70 p-4">
          <Text className="text-sm font-semibold text-espresso">ยังไม่มีรูปร่างกายของคุณ</Text>
          <Text className="mt-1 text-xs leading-5 text-[#8A7F72]">
            อัปโหลดรูป 4 ด้านก่อน แล้วกลับมาลองชุดบนรูปของคุณเอง
          </Text>
          <Pressable
            onPress={() => router.push("/screens/profile/imge")}
            className="mt-3 self-start rounded-full bg-espresso px-4 py-2"
          >
            <Text className="text-xs font-semibold text-[#F7F1E6]">อัปโหลดรูป</Text>
          </Pressable>
        </View>
      ) : null}

      {/* มุมมอง — เฉพาะมุมที่ผู้ลองมีรูป */}
      {subject && (
        <View className="mt-4 flex-row rounded-full bg-white/80 p-1">
          {TRY_ON_ANGLES.map((a) => {
            const available = !!subject.images[a.key];
            const active = angle === a.key;
            return (
              <Pressable
                key={a.key}
                disabled={!available}
                onPress={() => onAngleChange(a.key)}
                className={`flex-1 items-center rounded-full py-2 ${active ? "bg-espresso" : ""} ${
                  available ? "" : "opacity-30"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${active ? "text-gold-light" : "text-espresso/70"}`}
                >
                  {a.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
