import { NavLink, Outlet } from "react-router-dom";
import { useSelector } from "react-redux";
import { IonIcon } from "@ionic/react";
import { bodyOutline, imagesOutline, person, shieldCheckmarkOutline } from "ionicons/icons";

import Button from "../../../components/Button";
import DeleteAccount from "../../../components/profile/DeleteAccount";
import { useRequireAuth } from "../../../hooks/useRequireAuth";
import type { RootState } from "../../../store/store";

const MENU = [
  { name: "ข้อมูลสัดส่วน", path: "BodyPage", icon: bodyOutline },
  { name: "รูปภาพของฉัน", path: "UploadBodyImg", icon: imagesOutline },
  { name: "ความเป็นส่วนตัว", path: "Privacy", icon: shieldCheckmarkOutline },
];

export default function ProfilePage() {
  const user = useSelector((state: RootState) => state.user.user);
  const requireAuth = useRequireAuth();
  const initial = (user?.name || user?.email || "?").charAt(0).toUpperCase();

  return (
    <div className="flex min-h-[calc(100svh-64px)] w-full flex-col bg-[#FAF7F4] text-left">
      {/* แบนเนอร์เต็มความกว้าง — น้ำตาลเข้ม + วงแหวนทอง */}
      <header className="relative overflow-hidden bg-secondary px-4 pt-8 sm:px-8 lg:px-12 lg:pt-10">
        <div className="pointer-events-none absolute -right-24 -top-40 h-[30rem] w-[30rem] rounded-full border border-[#C9A66B]/20" />
        <div className="pointer-events-none absolute right-10 -top-16 h-72 w-72 rounded-full border border-[#C9A66B]/15" />

        <div className="relative flex flex-wrap items-center gap-5">
          <div className="h-20 w-20 shrink-0 rounded-full border border-[#C9A66B] p-1 lg:h-24 lg:w-24">
            <div className="flex h-full w-full items-center justify-center rounded-full bg-[#C9A66B] text-3xl font-semibold text-secondary">
              {user ? initial : <IonIcon icon={person} />}
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-[#C9A66B]">โปรไฟล์ของฉัน</p>
            <p className="mt-1 truncate text-2xl font-semibold text-[#F7F1E6] lg:text-3xl">
              {user ? user.name || "ผู้ใช้" : "ยังไม่ได้เข้าสู่ระบบ"}
            </p>
            <p className={`mt-1 text-sm text-[#F7F1E6]/70 ${user ? "truncate" : ""}`}>
              {user ? user.email : "เข้าสู่ระบบเพื่อบันทึกสัดส่วนและลองชุดด้วยรูปของคุณ"}
            </p>
          </div>
          {!user && (
            <Button variant="cream" size="lg" onClick={() => requireAuth()}>
              เข้าสู่ระบบ
            </Button>
          )}
        </div>

        <nav aria-label="เมนูโปรไฟล์" className="relative mt-8 flex gap-1 sm:gap-2">
          {MENU.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center justify-center gap-1 rounded-t-2xl px-2 py-3 text-center text-xs font-semibold transition sm:flex-none sm:flex-row sm:gap-2 sm:px-6 sm:text-sm ${
                  isActive
                    ? "bg-[#FAF7F4] text-secondary"
                    : "text-[#F7F1E6]/70 hover:bg-white/10 hover:text-[#F7F1E6]"
                }`
              }
            >
              <IonIcon icon={item.icon} className="text-lg text-[#C9A66B]" />
              {item.name}
            </NavLink>
          ))}
        </nav>
      </header>

      <div className="flex-1 px-4 py-6 sm:px-8 lg:px-12 lg:py-8">
        <Outlet />
      </div>

      <div className="px-4 pb-8 sm:px-8 lg:px-12">
        <DeleteAccount />
      </div>
    </div>
  );
}
