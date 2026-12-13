import { useCallback, useEffect, useState } from "react";

import { getConsents, setConsent, type ConsentType } from "../services/userconsentService";

/** วันที่ยินยอม (ISO) ของแต่ละข้อ — ไม่มี = ยังไม่ยินยอม/ถอนแล้ว */
export type GrantedConsents = Partial<Record<ConsentType, string>>;

/** ความยินยอมของผู้ใช้ — granted = null คือยังโหลดไม่เสร็จ/โหลดไม่สำเร็จ, change() บันทึกทันที */
export function useConsents(enabled: boolean) {
  const [granted, setGranted] = useState<GrantedConsents | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(
    () =>
      getConsents()
        .then((rows) => {
          setGranted(Object.fromEntries(rows.filter((r) => r.granted).map((r) => [r.type, r.granted_at])));
          setError("");
        })
        .catch(() => setError("โหลดความยินยอมไม่สำเร็จ")),
    [],
  );

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  const change = async (type: ConsentType, next: boolean) => {
    if (!granted || saving) return;
    setSaving(true);
    setError("");
    try {
      await setConsent([{ type, granted: next }]);
      setGranted({ ...granted, [type]: next ? new Date().toISOString() : undefined });
    } catch {
      setError("บันทึกความยินยอมไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  };

  return { granted, saving, error, change, reload };
}

export const formatConsentDate = (iso: string) =>
  new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
