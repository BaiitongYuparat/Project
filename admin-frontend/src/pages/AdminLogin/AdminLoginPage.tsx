import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { GoogleLogin } from "@react-oauth/google";
import { IonIcon } from "@ionic/react";
import { storefrontOutline } from "ionicons/icons";

import { loginAdmin } from "../../store/adminSlice";
import { loginAdminWithGoogle } from "../../services/adminAuthService";
import SuspendedModal from "../../components/SuspendedModal";
import type { Admin } from "../../types/admin";

// หน้า login ฝั่งผู้ดูแล (Super Admin + เจ้าของ/แอดมินร้าน) — แยกจาก LoginModal ของ shopper
export default function AdminLoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suspendedOpen, setSuspendedOpen] = useState(false);

  async function handleGoogleLogin(idToken: string) {
    setIsLoading(true);
    setError(null);
    try {
      const { admin } = await loginAdminWithGoogle(idToken);
      dispatch(loginAdmin(admin));
      navigateAfterLogin(admin);
    } catch (err: any) {
      console.error("Admin login failed", err);
      if (err?.response?.data?.code === "ADMIN_SUSPENDED") {
        setSuspendedOpen(true);
        return;
      }
      if (err?.response?.data?.code === "ADMIN_NOT_FOUND") {
        setError("ไม่พบบัญชีผู้ดูแลนี้ในระบบ — บัญชีผู้ดูแลสร้างผ่านการสมัครร้านหรือการเชิญเข้าร้านเท่านั้น");
        return;
      }
      setError(err?.response?.data?.message || "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setIsLoading(false);
    }
  }

  const navigateAfterLogin = (admin: Admin) => {
    // Super Admin → หน้าจัดการระบบทั้งหมด
    if (admin.role === "SUPER_ADMIN") {
      navigate("/superadmin", { replace: true });
      return;
    }

    // เจ้าของ/แอดมินร้าน → ร้านแรกที่ได้รับอนุมัติ
    const approvedBrand = admin.brandMemberships?.find(
      (brand) => brand.brandStatus === "APPROVED",
    );
    if (approvedBrand) {
      navigate(`/shopadmin/${approvedBrand.slug}`, { replace: true });
      return;
    }

    setError("บัญชีนี้ยังไม่มีร้านที่ได้รับอนุมัติ จึงเข้าใช้งานแดชบอร์ดไม่ได้");
  };

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#1E1512] px-4 py-12">
      {/* เวที — เอสเปรสโซเข้ม + แสงทอง */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_600px_at_50%_-10%,rgba(207,174,110,0.28),transparent_60%),radial-gradient(700px_500px_at_0%_100%,rgba(120,84,56,0.35),transparent_60%),radial-gradient(700px_500px_at_100%_100%,rgba(90,62,44,0.35),transparent_60%)]"
      />
      {/* ลายน้ำชื่อแบรนด์ */}
      <p
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[-0.18em] select-none text-center font-display text-[22vw] font-light italic leading-none text-[#DCC79A]/[0.05]"
      >
        LongDress
      </p>
      {/* กรอบทองรอบจอ */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-4 border border-[#DCC79A]/15 sm:inset-6" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-6 border border-[#DCC79A]/10 sm:inset-8" />

      <div className="relative w-full max-w-[460px]">
        {/* เหรียญโมโนแกรม */}
        <div className="relative z-10 mx-auto -mb-10 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-b from-[#F1E2BF] via-[#CFAE6E] to-[#9C7838] p-[1.5px] shadow-[0_12px_30px_-8px_rgba(0,0,0,0.6)]">
          <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-b from-[#4A3930] to-[#2A1F1A]">
            <div className="flex h-[64px] w-[64px] items-center justify-center rounded-full border border-[#DCC79A]/40">
              <span className="bg-gradient-to-b from-[#F6E7C4] to-[#C9A45F] bg-clip-text font-display text-[26px] font-medium italic leading-none text-transparent">
                LD
              </span>
            </div>
          </div>
        </div>

        {/* การ์ดงาช้าง + กรอบทองสองชั้น */}
        <div className="relative rounded-[6px] bg-gradient-to-b from-[#FFFDF8] to-[#F7F0E3] px-8 pb-10 pt-16 shadow-[0_50px_100px_-30px_rgba(0,0,0,0.7)] sm:px-12">
          <div aria-hidden="true" className="pointer-events-none absolute inset-2 border border-[#CFAE6E]/45" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-[11px] border border-[#CFAE6E]/20" />
          <span aria-hidden="true" className="pointer-events-none absolute h-6 w-6 border-[#CFAE6E] left-3 top-3 border-l border-t" />
          <span aria-hidden="true" className="pointer-events-none absolute h-6 w-6 border-[#CFAE6E] right-3 top-3 border-r border-t" />
          <span aria-hidden="true" className="pointer-events-none absolute h-6 w-6 border-[#CFAE6E] bottom-3 left-3 border-b border-l" />
          <span aria-hidden="true" className="pointer-events-none absolute h-6 w-6 border-[#CFAE6E] bottom-3 right-3 border-b border-r" />

          <div className="relative text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.42em] text-[#A8853F]">
              Maison · Admin Console
            </p>
            <h1 className="mt-4 pb-3 bg-gradient-to-b from-[#4A3930] to-[#2A1F1A] bg-clip-text font-display text-[52px] font-light italic leading-[1] tracking-tight text-transparent">
              LongDress
            </h1>

            {/* เส้นทองประกาย */}
            <div className="mx-auto mt-3 flex w-52 items-center gap-3" aria-hidden="true">
              <span className="relative h-px flex-1 overflow-hidden bg-gradient-to-r from-transparent to-[#CFAE6E]">
                <span className="absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white to-transparent" />
              </span>
              <span className="h-2 w-2 rotate-45 border border-[#CFAE6E] bg-[#F7F0E3]" />
              <span className="relative h-px flex-1 overflow-hidden bg-gradient-to-l from-transparent to-[#CFAE6E]">
                <span className="absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white to-transparent" />
              </span>
            </div>

            <h2 className="mt-6 text-lg font-semibold tracking-wide text-sand-900">
              เข้าสู่ระบบผู้ดูแล
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-sand-500">
              สำหรับเจ้าของร้าน แอดมินร้าน และผู้ดูแลระบบ
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="relative mt-6 border-l-2 border-red-400 bg-red-50/80 px-4 py-3 text-left text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="relative mt-8 flex min-h-[48px] justify-center">
            {isLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-col items-center gap-2 text-sand-900"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-5 w-5 animate-spin rounded-full border-2 border-[#CFAE6E] border-t-transparent"
                    aria-hidden="true"
                  />
                  <span className="font-medium">กำลังเข้าสู่ระบบ...</span>
                </div>
                <span className="text-sm text-sand-500">
                  กำลังตรวจสอบบัญชีของคุณ กรุณารอสักครู่
                </span>
              </div>
            ) : (
              <div className="rounded-full bg-gradient-to-r from-[#E9D5A6] via-[#C9A45F] to-[#E9D5A6] p-[1.5px] shadow-[0_10px_24px_-10px_rgba(156,120,56,0.7)] transition-transform hover:-translate-y-0.5">
                <div className="rounded-full bg-white p-[3px]">
                  <GoogleLogin
                    onSuccess={async (response) => {
                      if (response.credential) {
                        await handleGoogleLogin(response.credential);
                      }
                    }}
                    onError={() => {
                      console.error("Google Login failed");
                      setError("เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองอีกครั้ง");
                    }}
                    text="continue_with"
                    theme="outline"
                    size="large"
                    shape="pill"
                    width="290"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="relative mt-10 flex items-center justify-center gap-2 text-[11px] tracking-wide text-sand-400">
            <IonIcon icon={storefrontOutline} />
            ร้านถูกระงับจะเข้าใช้งานแดชบอร์ดไม่ได้
          </div>
        </div>

        <p className="mt-8 text-center text-[10px] uppercase tracking-[0.42em] text-[#DCC79A]/50">
          Virtual Try-On Platform
        </p>
      </div>

      {suspendedOpen && (
        <SuspendedModal
          title="บัญชีผู้ดูแลของคุณถูกระงับ"
          onClose={() => setSuspendedOpen(false)}
        />
      )}
    </div>
  );
}
