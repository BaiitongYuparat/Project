import { useEffect, useState } from "react";

import { getTryOnQuota, type TryOnQuota } from "../../services/tryonService";

interface Props {
  /** ไม่มี user = ไม่ดึงโควตา */
  userId?: string;
  /** เปลี่ยนค่าเพื่อดึงโควตาใหม่ (เช่นหลัง gen เสร็จ) */
  refreshKey?: number;
}

/** แสดงโควตา gen รูปที่เหลือของวันนี้ — บัญชี unlimited ไม่แสดง */
export default function QuotaNotice({ userId, refreshKey = 0 }: Props) {
  const [quota, setQuota] = useState<TryOnQuota | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getTryOnQuota()
      .then((q) => !cancelled && setQuota(q))
      .catch((err) => console.error("Load quota failed:", err));
    return () => {
      cancelled = true;
    };
  }, [userId, refreshKey]);

  if (!userId || !quota || quota.limit === null) return null;

  const exhausted = (quota.remaining ?? 0) <= 0;
  return (
    <p role="status" className={`mt-2 text-center text-sm ${exhausted ? "text-red-600" : "text-[#8A7F72]"}`}>
      {exhausted
        ? `ใช้ครบโควตาวันนี้แล้ว (${quota.used}/${quota.limit} รูป) รีเซ็ตเที่ยงคืน — ชุดที่เคยสร้างแล้วยังเปิดดูได้`
        : `โควตาวันนี้เหลือ ${quota.remaining}/${quota.limit} รูป (รีเซ็ตเที่ยงคืน)`}
    </p>
  );
}
