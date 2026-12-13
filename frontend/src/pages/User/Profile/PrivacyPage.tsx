import { useState } from "react";
import { useSelector } from "react-redux";

import { IonIcon } from "@ionic/react";
import { bodyOutline, imagesOutline } from "ionicons/icons";

import Button from "../../../components/Button";
import { CONSENT_ITEMS } from "../../../components/consentItems";
import { formatConsentDate, useConsents } from "../../../hooks/useConsents";
import { useRequireAuth } from "../../../hooks/useRequireAuth";
import type { ConsentType } from "../../../services/userconsentService";
import type { RootState } from "../../../store/store";

/** ความเป็นส่วนตัว — ดู/ให้/ถอนความยินยอมหลังสมัครแล้ว */
export default function PrivacyPage() {
  const user = useSelector((state: RootState) => state.user.user);
  const requireAuth = useRequireAuth();
  const { granted, saving, error, change, reload } = useConsents(!!user);
  const [withdrawing, setWithdrawing] = useState<ConsentType | null>(null);
  const withdrawItem = CONSENT_ITEMS.find((item) => item.type === withdrawing);

  const confirmWithdraw = async () => {
    if (!withdrawing) return;
    await change(withdrawing, false);
    setWithdrawing(null);
  };

  return (
    <div className="flex flex-col gap-5 text-left">
      <div>
        <h2 className="text-xl font-semibold text-secondary">ความเป็นส่วนตัว</h2>
        <p className="mt-1 text-sm text-[#8A7F72]">
          เลือกได้ว่าจะให้ AI ใช้ข้อมูลใดของคุณ เปลี่ยนได้ทุกเมื่อ
        </p>
      </div>

      {!user ? (
        <Button className="self-start" onClick={() => requireAuth()}>
          เข้าสู่ระบบเพื่อจัดการความยินยอม
        </Button>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {CONSENT_ITEMS.map((item) => {
            const grantedAt = granted?.[item.type];
            return (
              <div key={item.type} className="pd-card flex items-start gap-4 rounded-[28px] bg-white p-5 sm:p-8">
                <span className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#C9A66B]/30 bg-[#FBF7EF] text-3xl text-[#A8854A] sm:flex">
                  <IonIcon icon={item.type === "body_data" ? bodyOutline : imagesOutline} />
                </span>
                <div className="flex-1">
                  <p id={`consent-${item.type}`} className="font-semibold text-[#3B2A22]">
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-[#8A7F78]">{item.desc}</p>
                  {granted && (
                    <p className="mt-2 text-xs text-[#8A7F78]">
                      {grantedAt ? `ยินยอมเมื่อ ${formatConsentDate(grantedAt)}` : "ยังไม่ได้ยินยอม"}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!grantedAt}
                  aria-labelledby={`consent-${item.type}`}
                  disabled={!granted || saving}
                  onClick={() => (grantedAt ? setWithdrawing(item.type) : change(item.type, true))}
                  className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]/50 focus-visible:ring-offset-2 disabled:opacity-50 ${
                    grantedAt ? "bg-[#8B5E3C]" : "bg-stone-300"
                  }`}
                >
                  <span
                    className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      grantedAt ? "translate-x-5" : ""
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {user && error && (
        <p role="alert" className="text-sm text-red-600">
          {error}{" "}
          {!granted && (
            <button type="button" className="underline" onClick={reload}>
              ลองใหม่
            </button>
          )}
        </p>
      )}

      {withdrawItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="withdraw-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 id="withdraw-title" className="text-lg font-bold text-[#3B2A22]">
              ถอนความยินยอม?
            </h3>
            <p className="mt-2 text-sm text-[#8A7F78]">{withdrawItem.withdrawEffect}</p>
            <div className="mt-5 flex gap-2">
              <Button className="flex-1" variant="outline" disabled={saving} onClick={() => setWithdrawing(null)}>
                ยกเลิก
              </Button>
              <Button className="flex-1" variant="danger" loading={saving} onClick={confirmWithdraw}>
                ถอนความยินยอม
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
