import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { IonIcon } from "@ionic/react";
import { addCircleOutline } from "ionicons/icons";
import BodyFigure from "./BodyFigure";
import BodyForm, { type BodyFormValues } from "../../../components/BodyForm";
import { getBody, updateBody } from "../../../services/bodyService";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../../store/store";
import { setBody } from "../../../store/bodySlice";
import { getMe, updateMe } from "../../../services/userService";
import GenderSelector from "../../../components/GenderSelector";
import type { Gender } from "../../../types/user";
import { bodyTypeLabel } from "../../../utils/bodyType";
import Button from "../../../components/Button";
import { ensureConsent } from "../../../services/userconsentService";
import { useRequireAuth } from "../../../hooks/useRequireAuth";

const STATS = [
  { key: "height", label: "ส่วนสูง", unit: "ซม." },
  { key: "weight", label: "น้ำหนัก", unit: "กก." },
  { key: "chest", label: "รอบอก", unit: "นิ้ว" },
  { key: "waist", label: "รอบเอว", unit: "นิ้ว" },
  { key: "hips", label: "รอบสะโพก", unit: "นิ้ว" },
] as const;

const formatBodyValue = (value: number | null | undefined, suffix: string) =>
  value == null ? "—" : `${value} ${suffix}`;

export default function BodyPage() {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const body = useSelector((state: RootState) => state.body.body);
  const bodyType = useSelector((state: RootState) => state.bodyType.bodyType);
  const user = useSelector((state: RootState) => state.user.user);
  const [gender, setGender] = useState<Gender | "">("");

  const requireAuth = useRequireAuth();

  useEffect(() => {
    if (!user) return;

    getMe()
      .then((u) => {
        if (u.gender) setGender(u.gender);
      })
      .catch((e) => console.error("Load user failed:", e));

    const loadLatestBody = async () => {
      try {
        const latestBody = await getBody();
        dispatch(setBody(latestBody));
        // ไม่ปิดฟอร์มถ้าผู้ใช้กดแก้ไขอยู่ — effect นี้รันซ้ำได้ทุกครั้งที่ user เปลี่ยน
      } catch {
        dispatch(setBody(null));
        setIsEditing(true);
      }
    };

    loadLatestBody();
  }, [dispatch, user]);

  const handleSaveBody = async (data: BodyFormValues) => {
    if (!requireAuth()) return;

    if (!gender) {
      setError("กรุณาเลือกเพศก่อนบันทึก เพื่อใช้ในการวิเคราะห์รูปร่าง");
      return;
    }

    // ถอนความยินยอมไว้ → เปิด popup ให้ยินยอมก่อนส่งข้อมูล
    if (!(await ensureConsent("body_data"))) {
      setError("ต้องยินยอมให้ใช้ข้อมูลสรีระก่อน จึงจะบันทึกได้");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      await updateMe({ gender });
      const updatedBody = await updateBody(data);
      dispatch(setBody(updatedBody));
      setIsEditing(false);
    } catch (error) {
      console.error("Update body failed:", error);
      setError("บันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง");
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 text-left">
      {!isEditing && body && (
        <section className="pd-card grid overflow-hidden rounded-[28px] bg-white lg:grid-cols-[minmax(340px,2fr)_3fr]">
          <BodyFigure body={body} bodyType={bodyType?.body_type} />

          <div className="flex flex-col justify-center gap-6 p-5 sm:p-8 xl:p-12">
            <div>
              <p className="text-sm text-[#A8854A]">
                รูปร่างของคุณ{gender && ` · เพศ${gender === "FEMALE" ? "หญิง" : "ชาย"}`}
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-secondary sm:text-4xl">
                {bodyType ? bodyTypeLabel(bodyType.body_type) : "ยังไม่ได้วิเคราะห์"}
              </h2>
              <p className="mt-3 max-w-2xl leading-7 text-[#6B5A4E]">
                {bodyType?.description ||
                  "ให้ AI วิเคราะห์รูปร่างจากสัดส่วนของคุณ แล้วแนะนำลุคที่เหมาะให้"}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              {STATS.map((stat, index) => (
                <div
                  key={stat.key}
                  className={`rounded-2xl bg-[#FBF7EF] px-4 py-5 text-center ${
                    index < 2 ? "sm:col-span-3" : "sm:col-span-2 last:col-span-2"
                  }`}
                >
                  <dt className="text-sm text-[#8A7F72]">{stat.label}</dt>
                  <dd className="mt-1 text-2xl font-semibold text-secondary">
                    {formatBodyValue(body[stat.key], stat.unit)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap gap-3">
              <Button size="lg" onClick={() => setIsEditing(true)}>
                แก้ไขข้อมูล
              </Button>
              <Button size="lg" variant="cream-outline" onClick={() => navigate("/ai")}>
                {bodyType ? "ดูลุคที่เหมาะกับคุณ" : "วิเคราะห์รูปร่างด้วย AI"}
              </Button>
            </div>
          </div>
        </section>
      )}

      {!isEditing && !body && (
        <button
          type="button"
          onClick={() => setIsEditing(true)}
          className="flex items-center gap-3 rounded-[22px] border border-dashed border-[#C9A66B]/60 bg-[#FBF7EF] p-5 text-left transition hover:bg-[#F5EDDD]"
        >
          <IonIcon icon={addCircleOutline} className="shrink-0 text-3xl text-[#A8854A]" />
          <span>
            <span className="block font-semibold text-secondary">เพิ่มข้อมูลร่างกาย</span>
            <span className="mt-0.5 block text-sm text-[#8A7F72]">
              ให้ AI วิเคราะห์รูปร่างและแนะนำชุดที่เหมาะกับคุณ
            </span>
          </span>
        </button>
      )}

      {isEditing && (
        <div className="grid gap-5 lg:grid-cols-[minmax(340px,2fr)_3fr] lg:items-start">
          <div className="pd-card hidden overflow-hidden rounded-[28px] lg:sticky lg:top-6 lg:block">
            <BodyFigure body={body} bodyType={bodyType?.body_type} />
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="text-2xl font-semibold text-secondary">
              {body ? "แก้ไขข้อมูลร่างกาย" : "เพิ่มข้อมูลร่างกาย"}
            </h2>
            <GenderSelector value={gender} onChange={setGender} />
            <BodyForm initialData={body} onSubmit={handleSaveBody} isLoading={isSaving}>
              {error && (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600" role="alert">
                  {error}
                </p>
              )}
            </BodyForm>
            {body && (
              <Button
                variant="outline"
                size="lg"
                disabled={isSaving}
                onClick={() => {
                  setError("");
                  setIsEditing(false);
                }}
              >
                ยกเลิก
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
