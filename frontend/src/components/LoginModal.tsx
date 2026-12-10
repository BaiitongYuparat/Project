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
      console.log("ข้อมูลที่ได้จาก Backend:", result)
      dispatch(login(result.user))

      await onLoginSuccess(result.user);
    } catch (error: any) {
      console.log("Login Failed", error);
      if (error?.response?.data?.code === "USER_SUSPENDED") {
        // เก็บสถานะคำร้องล่าสุดจาก backend (null ถ้ายังไม่เคยยื่น) เพื่อแสดงแจ้งเตือนใน modal
        const appeal = (error.response.data.appeal ?? null) as AppealSummary | null;
        dispatch(setSuspendedAppeal(appeal));
        dispatch(closeLogin());
        dispatch(openSuspended());
      } else if (!error?.response) {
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
                 bg-black/50 p-4"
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
        className="relative w-full max-w-md rounded-2xl
                   bg-white p-8 text-gray-900 shadow-xl"
      >
        <h2
          id="login-title"
          className="mb-2 text-center text-secondary text-2xl font-bold"
        >
          Welcome to LongDress
        </h2>

        <p className="mb-6 text-center text-sm text-gray-500">
          ใช้บัญชี Google เพื่อเข้าสู่ระบบหรือสร้างบัญชีในขั้นตอนเดียว
        </p>

        {errorMessage && (
          <p role="alert" className="mb-4 text-center text-sm text-red-600">
            {errorMessage}
          </p>
        )}

        <div className="flex min-h-[44px] justify-center">
          {isLoading ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center gap-2 text-secondary"
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-5 w-5 animate-spin rounded-full border-2
                             border-current border-t-transparent"
                  aria-hidden="true"
                />
                <span className="font-medium">กำลังเข้าสู่ระบบ...</span>
              </div>
              <span className="text-sm text-gray-500">
                กำลังตรวจสอบบัญชีของคุณ กรุณารอสักครู่
              </span>
            </div>
          ) : (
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
              theme="outline"
              size="large"
              shape="rectangular"
            />
          )}
        </div>
      </div>
    </div>
  );
}
