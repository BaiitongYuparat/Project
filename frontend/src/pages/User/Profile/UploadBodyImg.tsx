import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { IonIcon } from "@ionic/react";
import { cameraOutline } from "ionicons/icons";
import type { RootState } from "../../../store/store";
import {
  getBodyImages,
  verifyBodyImage,
  saveBodyImages,
  type SavedImage,
} from "../../../services/bodyService";
import { ensureConsent } from "../../../services/userconsentService";
import BodyPhotoHints from "./BodyPhotoHints";
import { useRequireAuth } from "../../../hooks/useRequireAuth";

import Button from "../../../components/Button";

const ANGLES = [
  { key: "front", label: "หน้า" },
  { key: "back",  label: "หลัง" },
  { key: "left",  label: "ซ้าย" },
  { key: "right", label: "ขวา"  },
] as const;

type AngleKey     = (typeof ANGLES)[number]["key"];
type FileMap      = Partial<Record<AngleKey, File>>;
type VerifyStatus = "idle" | "verifying" | "passed" | "failed";
type StatusMap    = Partial<Record<AngleKey, VerifyStatus>>;
type TempKeyMap   = Partial<Record<AngleKey, string>>;
type ErrorMap     = Partial<Record<AngleKey, string>>; 

export default function UploadBodyImg() {
  const body = useSelector((state: RootState) => state.body.body);
  const [files,       setFiles]       = useState<FileMap>({});
  const [status,      setStatus]      = useState<StatusMap>({});
  const [tempKeys,    setTempKeys]    = useState<TempKeyMap>({});
  const [angleErrors, setAngleErrors] = useState<ErrorMap>({});  
  const [loading,     setLoading]     = useState(false);
  const [success,     setSuccess]     = useState(false);
  const [savedImages, setSavedImages] = useState<Record<string, string>>({});
  const inputRefs = useRef<Partial<Record<AngleKey, HTMLInputElement>>>({});

  const requireAuth = useRequireAuth();

  useEffect(() => {
    if (!body?.id) return;
    getBodyImages(body.id)
      .then((images: SavedImage[]) => {
        const imageMap: Record<string, string> = {};
        images.forEach((img) => { imageMap[img.angle] = img.s3; });
        setSavedImages(imageMap);
      })
      .catch((err) => console.error("Failed to fetch images:", err));
  }, [body?.id]);

  const handleFileChange = async (angle: AngleKey, file: File | undefined) => {
    if (!file) return;
    if (!requireAuth()) return;
    // ต้องยินยอมก่อนรูปจะถูกส่งออกจากเครื่อง
    if (!(await ensureConsent("photo_analysis"))) {
      setAngleErrors((prev) => ({ ...prev, [angle]: "ต้องยินยอมให้ใช้รูปภาพก่อน จึงจะอัพโหลดได้" }));
      return;
    }

    setFiles((prev)  => ({ ...prev, [angle]: file }));
    setStatus((prev) => ({ ...prev, [angle]: "verifying" }));
    setTempKeys((prev) => ({ ...prev, [angle]: undefined }));
    setSuccess(false);

    // ล้างเฉพาะ error ของมุมนี้ ไม่แตะมุมอื่น
    setAngleErrors((prev) => {
      const next = { ...prev };
      delete next[angle];
      return next;
    });

    try {
      const tempKey = await verifyBodyImage(angle, file);
      setTempKeys((prev) => ({ ...prev, [angle]: tempKey }));
      setStatus((prev)   => ({ ...prev, [angle]: "passed" }));
    } catch (err: any) {
      setStatus((prev) => ({ ...prev, [angle]: "failed" }));
      const reason = err.response?.data?.reason ?? "รูปไม่ผ่านการตรวจสอบ";
      // ✅ เก็บ error แยกตาม key ไม่ทับมุมอื่น
      setAngleErrors((prev) => ({ ...prev, [angle]: reason }));
    }
  };

  const allNewFilesVerified = ANGLES.every(
    (a) => !files[a.key] || status[a.key] === "passed"
  );
  const allAnglesHaveImage = ANGLES.every(
    (a) => files[a.key] || savedImages[a.key]
  );

  const handleSubmit = async () => {
    if (!requireAuth()) return;

    if (!body?.id) {
      setAngleErrors({ front: "ไม่พบข้อมูลร่างกาย กรุณากรอกข้อมูลสัดส่วนก่อน" });
      return;
    }
    if (!allAnglesHaveImage) {
      const missing: ErrorMap = {};
      ANGLES.filter((a) => !files[a.key] && !savedImages[a.key])
            .forEach((a) => { missing[a.key] = "กรุณาอัพโหลดรูปมุมนี้"; });
      setAngleErrors(missing);
      return;
    }
    if (!allNewFilesVerified) {
      setAngleErrors((prev) => {
        const next = { ...prev };
        ANGLES.forEach((a) => {
          if (status[a.key] === "verifying")
            next[a.key] = "กรุณารอการตรวจสอบให้เสร็จสิ้น";
        });
        return next;
      });
      return;
    }
    if (Object.keys(tempKeys).length === 0) {
      setAngleErrors({ front: "กรุณาเลือกรูปอย่างน้อยหนึ่งมุม" });
      return;
    }

    setLoading(true);
    setAngleErrors({});

    try {
      await saveBodyImages(body.id, tempKeys);
      const refreshed = await getBodyImages(body.id);
      const refreshedMap: Record<string, string> = {};
      refreshed.forEach((img) => { refreshedMap[img.angle] = img.s3; });
      setSavedImages(refreshedMap);
      setFiles({});
      setTempKeys({});
      setStatus({});
      setSuccess(true);
    } catch (err: any) {
      setAngleErrors({ front: err.response?.data?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่" });
    } finally {
      setLoading(false);
    }
  };

  // มุมที่มี error
  const failedAngles = ANGLES.filter((a) => angleErrors[a.key]);

  const readyCount = ANGLES.filter((a) => files[a.key] || savedImages[a.key]).length;

  return (
    <div className="flex flex-col gap-5 text-left">
      {/* สรุปความคืบหน้า */}
      <section className="relative overflow-hidden rounded-[28px] bg-secondary p-6 shadow-[0_18px_40px_-18px_rgba(59,44,37,0.6)]">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-[#C9A66B]/20" />
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#F7F1E6]">รูปภาพของฉัน</h2>
            <p className="mt-1 text-sm text-[#F7F1E6]/70">
              เพิ่มรูปให้ครบ 4 มุม เพื่อให้ AI ลองเสื้อผ้าได้แม่นยำขึ้น
            </p>
          </div>
          <p className="shrink-0 text-3xl font-semibold text-[#E3C891]">
            {readyCount}
            <span className="text-base text-[#F7F1E6]/60">/4</span>
          </p>
        </div>
        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          {ANGLES.map((a, index) => (
            <span
              key={a.key}
              className={`h-1.5 flex-1 rounded-full ${index < readyCount ? "bg-[#C9A66B]" : "bg-white/15"}`}
            />
          ))}
        </div>
      </section>

      <BodyPhotoHints />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
        {ANGLES.map((angle) => {
          const file        = files[angle.key];
          const angleStatus = status[angle.key];
          const hasError    = !!angleErrors[angle.key];
          const hasImage    = !!file || !!savedImages[angle.key];

          return (
            <div
              key={angle.key}
              className={`pd-card flex flex-col gap-2.5 rounded-[22px] border-2 bg-white p-2.5 ${
                angleStatus === "passed"
                  ? "border-green-500"
                  : angleStatus === "failed" || hasError
                    ? "border-red-400"
                    : angleStatus === "verifying"
                      ? "border-[#C9A66B]"
                      : "border-transparent"
              }`}
            >
              <div
                className={`relative flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-2xl bg-[#FBF7EF] ${
                  hasImage ? "" : "border border-dashed border-[#C9A66B]/60 hover:bg-[#F5EDDD]"
                }`}
                onClick={() =>
                  requireAuth(() => inputRefs.current[angle.key]?.click())
                }
              >
                {file ? (
                  <img
                    src={URL.createObjectURL(file)}
                    alt={angle.label}
                    className="h-full w-full object-contain"
                  />
                ) : savedImages[angle.key] ? (
                  <img
                    src={savedImages[angle.key]}
                    alt={angle.label}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#C9A66B]/30 bg-white text-xl text-[#A8854A]">
                      <IonIcon icon={cameraOutline} />
                    </span>
                    <span className="text-xs text-[#8A7F72]">กดเพื่อเพิ่มรูป</span>
                  </div>
                )}
                {angleStatus === "verifying" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                    <span className="text-sm text-white">กำลังตรวจสอบ...</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between px-1">
                <span className="font-semibold text-secondary">{angle.label}</span>
                {angleStatus === "verifying" && (
                  <span className="text-xs text-[#A8854A]">กำลังตรวจ...</span>
                )}
                {angleStatus === "passed" && (
                  <span className="text-xs font-semibold text-green-700">✓ ผ่าน</span>
                )}
                {angleStatus === "failed" && (
                  <span className="text-xs font-semibold text-red-600">✗ ไม่ผ่าน</span>
                )}
              </div>

              <Button
                variant="cream-outline"
                size="sm"
                onClick={() =>
                  requireAuth(() => inputRefs.current[angle.key]?.click())
                }
                disabled={angleStatus === "verifying"}
              >
                {hasImage ? "เปลี่ยนรูป" : "อัพโหลดรูป"}
              </Button>

              <input
                ref={(el) => { if (el) inputRefs.current[angle.key] = el; }}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  e.target.value = ""; // เลือกไฟล์เดิมซ้ำได้ (เช่น เพิ่งกดไม่ยินยอม)
                  handleFileChange(angle.key, picked);
                }}
              />
            </div>
          );
        })}
      </div>

      {/* แสดง error ทุกมุมที่ fail พร้อมเหตุผล ไม่หายเมื่อแก้มุมอื่น */}
      {failedAngles.length > 0 && (
        <div className="rounded-[22px] border border-red-200 bg-red-50 p-4">
          <p className="mb-2 text-sm font-semibold text-red-700">
            รูปที่ไม่ผ่านการตรวจสอบ ({failedAngles.length} มุม)
          </p>
          <ul className="space-y-1">
            {failedAngles.map((a) => (
              <li key={a.key} className="flex gap-2 text-sm text-red-600">
                <span className="shrink-0 font-medium">✗ {a.label}:</span>
                <span className="text-left">{angleErrors[a.key]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {success && (
        <div className="rounded-2xl bg-green-50 p-4 text-sm text-green-700">
          อัพโหลดรูปสำเร็จแล้ว ✓
        </div>
      )}

      <Button
        variant="primary"
        size="lg"
        className="w-full"
        onClick={handleSubmit}
        disabled={loading || Object.keys(tempKeys).length === 0 || !allNewFilesVerified}
      >
        {loading ? "กำลังบันทึก..." : "บันทึกรูปภาพ"}
      </Button>
    </div>
  );
}