import { GoogleLogin } from "@react-oauth/google";
import { loginWithGoogle } from "../services/authService";
import { useState } from "react";
import { useDispatch } from 'react-redux'
import { login } from "../store/userSlice";
import {
  closeLogin,
  openSuspended,
  setSuspendedAppeal,
} from "../store/uiSlice";
import type { AppealSummary } from "../types/appeal";
import type { User } from "../types/user";

type LoginModalProps = {
  onLoginSuccess: (user: User) => void | Promise<void>;
};

export default function LoginModal({ onLoginSuccess }: LoginModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const dispatch = useDispatch();

  async function handleGoogleLogin(idToken: string) {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await loginWithGoogle(idToken);
      dispatch(login(result.user))

      await onLoginSuccess(result.user);
    } catch (error) {
      // backend ส่ง code/appeal มาใน response.data — ใช้โครงสร้างตรง ๆ ไม่ผูกกับชนิด error ของ lib
      const failure = error as {
        response?: { data?: { code?: string; appeal?: AppealSummary | null } };
      } | null;

      if (failure?.response?.data?.code === "USER_SUSPENDED") {
        // เก็บสถานะคำร้องล่าสุดจาก backend (null ถ้ายังไม่เคยยื่น) เพื่อแสดงแจ้งเตือนใน modal
        const appeal = failure.response.data.appeal ?? null;
        dispatch(setSuspendedAppeal(appeal));
        dispatch(closeLogin());
        dispatch(openSuspended());
      } else if (!failure?.response) {
        setErrorMessage("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
      } else {
        setErrorMessage("เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center
                 bg-[#14100D]/75 p-4 backdrop-blur-[3px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isLoading) {
          dispatch(closeLogin());
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
        className="relative grid w-full max-w-[960px] animate-login-pop overflow-hidden bg-[#FBF8F3] text-[#1C1512]
                   shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)] sm:min-h-[580px] sm:grid-cols-[0.85fr_1.15fr]"
      >
        {/* แผงภาพ — ลายเส้นชุดราตรี */}
        <aside className="relative hidden overflow-hidden bg-[#2A201B] sm:block">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(420px_320px_at_50%_30%,rgba(201,164,95,0.22),transparent_70%)]"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 200 400"
            fill="none"
            stroke="#E9DCC3"
            strokeWidth="0.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute inset-x-0 bottom-0 mx-auto h-[88%] opacity-90"
          >
            {/* กรอบกระจกทรงโค้ง 2 ชั้น */}
            <path d="M46 330 V120 A54 54 0 0 1 154 120 V330 Z" />
            <path d="M54 322 V122 A46 46 0 0 1 146 122 V322 Z" opacity="0.6" />
            {/* ยอดประดับ */}
            <path d="M100 66 V56 M95 61 H105" />
            <circle cx="100" cy="50" r="3" />
            {/* แสงสะท้อนในกระจก */}
            <path d="M70 200 L112 140" opacity="0.45" />
            <path d="M74 232 L128 156" opacity="0.3" />
            <path d="M80 300 L134 226" opacity="0.2" />
            {/* ขาตั้ง */}
            <path d="M60 330 L44 392 M140 330 L156 392" />
            <path d="M100 330 V384" opacity="0.6" />
            <path d="M30 392 H170" />
            {/* ประกาย */}
            <path d="M162 96 v14 M155 103 h14" strokeWidth="0.7" />
            <path d="M34 168 v9 M29.5 172.5 h9" strokeWidth="0.6" opacity="0.7" />
            <path d="M150 262 v7 M146.5 265.5 h7" strokeWidth="0.6" opacity="0.6" />
          </svg>

          <div className="relative flex h-full flex-col justify-between p-9 text-[#E9DCC3]">
            <span className="text-[11px] uppercase tracking-[0.42em] text-[#E9DCC3]/70">
              Collection
            </span>
          </div>
        </aside>

        {/* ฝั่งเนื้อหา — หัวนิตยสาร */}
        <section className="relative flex flex-col items-center justify-center text-center px-8 py-12 sm:px-16 sm:py-16">
          <button
            type="button"
            aria-label="ปิดหน้าต่าง"
            disabled={isLoading}
            onClick={() => dispatch(closeLogin())}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center text-2xl leading-none text-[#1C1512]/40 transition-colors hover:text-[#1C1512] disabled:opacity-30"
          >
            ×
          </button>

          <h2 id="login-title">
            <span className="block font-display text-[26px] font-light italic sm:text-[30px] leading-none text-[#1C1512]/70">
              Welcome to
            </span>
            <span className="mt-2 block font-display text-[64px] font-medium leading-[0.92] tracking-[-0.02em] sm:text-[92px]">
              LongDress
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-[34ch] text-[15px] leading-relaxed text-[#6B5E54]">
            ใช้บัญชี Google เพื่อเข้าสู่ระบบหรือสร้างบัญชีในขั้นตอนเดียว
          </p>

          {errorMessage && (
            <p
              role="alert"
              className="mt-5 text-sm text-[#9B2C2C]"
            >
              {errorMessage}
            </p>
          )}

          <div className="mt-10 flex min-h-[56px] w-full items-center justify-center">
            {isLoading ? (
              <div role="status" aria-live="polite" className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-3">
                  <span
                    className="h-4 w-4 animate-spin rounded-full border border-[#1C1512] border-t-transparent"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium tracking-wide">กำลังเข้าสู่ระบบ...</span>
                </div>
                <span className="text-xs text-[#6B5E54]">
                  กำลังตรวจสอบบัญชีของคุณ กรุณารอสักครู่
                </span>
              </div>
            ) : (
              <div className="group relative w-full max-w-[380px]">
                {/* ปุ่มที่มองเห็น — เอสเปรสโซ + เส้นทองด้านใน + แสงวาบตอน hover */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none relative flex h-14 items-center overflow-hidden
                             bg-gradient-to-b from-[#3A2D26] to-[#1F1714] pl-2 pr-6 text-[#F4EBDC]
                             shadow-[0_18px_36px_-16px_rgba(28,20,16,0.75),inset_0_1px_0_rgba(255,255,255,0.08)]
                             transition-all duration-300 group-hover:-translate-y-0.5
                             group-hover:shadow-[0_24px_44px_-16px_rgba(28,20,16,0.85),inset_0_1px_0_rgba(255,255,255,0.1)]"
                >
                  <span className="absolute inset-[5px] border border-[#C9A45F]/35 transition-colors duration-300 group-hover:border-[#C9A45F]/70" />
                  <span className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent opacity-0 transition-all duration-700 group-hover:left-[120%] group-hover:opacity-100" />

                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center border-r border-[#C9A45F]/30">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FBF8F3]">
                        <svg viewBox="0 0 48 48" className="h-4 w-4">
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                        <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.5 24c0-1.59.28-3.14.76-4.59l-7.98-6.19A23.94 23.94 0 0 0 0 24c0 3.87.92 7.53 2.56 10.78l7.97-6.19z" />
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      </svg>
                    </span>
                  </span>
                  <span className="relative ml-5 flex-1 text-[13px] font-medium uppercase tracking-[0.26em]">
                    Continue with Google
                  </span>
                  <span className="relative font-display text-2xl italic text-[#DCC79A] transition-transform duration-300 group-hover:translate-x-1.5">
                    →
                  </span>
                </div>
                {/* ปุ่มจริงของ Google — โปร่งใส วางทับเพื่อรับคลิก */}
                <div className="absolute inset-0 overflow-hidden opacity-[0.01]">
                  <div className="origin-top-left [transform:scale(1.27,1.45)]">
                  <GoogleLogin
                    onSuccess={async (response) => {
                      if (response.credential) {
                        await handleGoogleLogin(response.credential);
                        console.log("Login Successful");
                      }
                    }}
                    onError={() => {
                      console.error("Google Login failed");
                      setErrorMessage("เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
                    }}
                    text="continue_with"
                    size="large"
                    shape="square"
                    width="300"
                  />
                  </div>
                </div>
              </div>
            )}
          </div>

        </section>
      </div>
    </div>
  );
}
