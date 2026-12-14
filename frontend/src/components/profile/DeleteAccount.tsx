import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { IonIcon } from "@ionic/react";
import {
  alertCircleOutline,
  bodyOutline,
  chatbubbleEllipsesOutline,
  checkmarkCircle,
  closeOutline,
  heartOutline,
  imagesOutline,
  shirtOutline,
  trashOutline,
} from "ionicons/icons";

import type { AppDispatch, RootState } from "../../store/store";
import { logout } from "../../store/userSlice";
import { clearUserData } from "../../store/tryonSlice";
import { clearStylistLikes } from "../../store/stylistLikesSlice";
import { deleteMyAccount } from "../../services/userService";

import Button from "../Button";

const CONFIRM_TEXT = "ลบบัญชี";

const DELETED_ITEMS = [
  { icon: bodyOutline, text: "ข้อมูลบัญชีและสัดส่วนร่างกาย" },
  { icon: imagesOutline, text: "รูปภาพร่างกายและผลวิเคราะห์รูปร่าง" },
  { icon: shirtOutline, text: "ประวัติการลองชุดและรูปที่สร้างไว้" },
  { icon: heartOutline, text: "ลุคที่บันทึก รายการโปรด และเสื้อผ้าของฉัน" },
  { icon: chatbubbleEllipsesOutline, text: "รายงานปัญหาและคำร้องต่าง ๆ" },
];

// ปุ่ม + modal ยืนยันให้ shopper ลบบัญชีของตัวเอง (ลบข้อมูลทั้งหมด กู้คืนไม่ได้)
export default function DeleteAccount() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const user = useSelector((state: RootState) => state.user.user);

  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmed = confirmText.trim() === CONFIRM_TEXT;

  const close = () => {
    if (loading) return;
    setOpen(false);
    setConfirmText("");
    setError(null);
  };

  // กด Esc เพื่อปิด (ยกเว้นระหว่างกำลังลบ)
  useEffect(() => {
    if (!open || loading) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      setConfirmText("");
      setError(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading]);

  if (!user) return null;

  const handleDelete = async () => {
    setLoading(true);
    setError(null);
    try {
      await deleteMyAccount();
      dispatch(clearUserData(user.id));
      dispatch(clearStylistLikes(user.id));
      dispatch(logout());
      navigate("/", { replace: true });
      window.alert("ลบบัญชีและข้อมูลทั้งหมดของคุณเรียบร้อยแล้ว");
    } catch (err) {
      console.error("Delete account failed:", err);
      setError("ลบบัญชีไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      setLoading(false);
    }
  };

  return (
    <>
      <section className="pd-card flex flex-col gap-4 rounded-[28px] bg-white p-5 text-left sm:flex-row sm:items-center sm:p-8">
        <div className="flex flex-1 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#9B2C2C]/15 bg-[#FBF1EF] text-xl text-[#9B2C2C] sm:h-16 sm:w-16 sm:text-3xl">
            <IonIcon icon={trashOutline} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-[#3B2A22]">ลบบัญชีของฉัน</p>
            <p className="mt-1 text-sm leading-relaxed text-[#8A7F78]">
              ลบบัญชีและข้อมูลทั้งหมดของคุณอย่างถาวร กู้คืนไม่ได้
            </p>
          </div>
        </div>
        <Button
          variant="danger-outline"
          className="w-full sm:w-auto"
          onClick={() => setOpen(true)}
        >
          ลบบัญชี
        </Button>
      </section>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14100D]/70 p-4 backdrop-blur-[3px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            aria-describedby="delete-account-desc"
            className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md animate-login-pop overflow-y-auto rounded-[28px] bg-[#FBF8F3] p-6 text-left shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)] motion-reduce:animate-none sm:p-8"
          >
            <button
              type="button"
              aria-label="ปิด"
              onClick={close}
              disabled={loading}
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full text-2xl text-[#8A7F78] transition-colors hover:bg-secondary/5 hover:text-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary/30 disabled:opacity-40"
            >
              <IonIcon icon={closeOutline} aria-hidden="true" />
            </button>

            <div className="flex flex-col items-center text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#9B2C2C]/15 bg-[#F8E9E6] text-3xl text-[#9B2C2C]">
                <IonIcon icon={trashOutline} aria-hidden="true" />
              </span>
              <h3 id="delete-account-title" className="mt-4 text-xl font-semibold text-secondary">
                ลบบัญชีถาวร?
              </h3>
              <p id="delete-account-desc" className="mt-1.5 text-sm leading-relaxed text-[#6B5E54]">
                ข้อมูลต่อไปนี้จะถูกลบทั้งหมดและกู้คืนไม่ได้
              </p>
              {user.email && (
                <p className="mt-3 max-w-full truncate rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-secondary">
                  {user.email}
                </p>
              )}
            </div>

            <ul className="mt-5 divide-y divide-[#EFE7DB] rounded-2xl border border-[#EFE7DB] bg-white px-4">
              {DELETED_ITEMS.map((item) => (
                <li key={item.text} className="flex items-center gap-3 py-2.5 text-sm text-[#5F5144]">
                  <IonIcon icon={item.icon} aria-hidden="true" className="shrink-0 text-lg text-[#A8854A]" />
                  {item.text}
                </li>
              ))}
            </ul>

            <label className="mt-5 block text-sm text-[#5F5144]">
              พิมพ์ <span className="font-semibold text-[#9B2C2C]">{CONFIRM_TEXT}</span> เพื่อยืนยัน
              <span className="relative mt-2 block">
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={CONFIRM_TEXT}
                  disabled={loading}
                  autoComplete="off"
                  autoFocus
                  className="h-12 w-full rounded-xl border border-[#E5DED2] bg-white pl-4 pr-11 text-base text-secondary outline-none transition placeholder:text-[#C9BFB2] focus:border-[#9B2C2C]/50 focus:ring-4 focus:ring-[#9B2C2C]/10 disabled:opacity-60"
                />
                {confirmed && (
                  <IonIcon
                    icon={checkmarkCircle}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xl text-[#9B2C2C]"
                  />
                )}
              </span>
            </label>

            {error && (
              <p role="alert" className="mt-3 flex items-center gap-2 rounded-xl bg-[#F8E9E6] px-4 py-3 text-sm text-[#9B2C2C]">
                <IonIcon icon={alertCircleOutline} aria-hidden="true" className="shrink-0 text-lg" />
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="outline" size="lg" className="sm:flex-1" onClick={close} disabled={loading}>
                ยกเลิก
              </Button>
              <Button
                variant="delete"
                size="lg"
                className="sm:flex-1"
                onClick={handleDelete}
                disabled={!confirmed}
                loading={loading}
              >
                {loading ? "กำลังลบ..." : "ลบบัญชีถาวร"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
