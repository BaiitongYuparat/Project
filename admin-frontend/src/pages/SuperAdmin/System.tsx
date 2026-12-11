import { useCallback, useEffect, useState } from "react";
import Button from "../../components/Button";
import Switch from "../../components/Switch";
import Toast from "../../components/Toast";
import {
  DAILY_LIMIT_MAX,
  MAX_PENDING_MAX,
  getTryOnRateLimit,
  saveTryOnRateLimit,
  type TryOnRateLimitConfig,
} from "../../services/SuperAdmin/tryonConfigService";

const inputClass =
  "w-28 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-300 disabled:bg-stone-100 disabled:text-stone-400";

const isInt = (v: string, min: number, max: number) => {
  const n = Number(v);
  return v.trim() !== "" && Number.isInteger(n) && n >= min && n <= max;
};

function AiRateLimitCard() {
  const [saved, setSaved] = useState<TryOnRateLimitConfig | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [dailyLimit, setDailyLimit] = useState("");
  const [maxPending, setMaxPending] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const apply = (c: TryOnRateLimitConfig) => {
    setSaved(c);
    setEnabled(c.limit_enabled);
    setDailyLimit(String(c.daily_limit));
    setMaxPending(String(c.max_pending));
  };

  // setState อยู่ใน callback ของ promise (ไม่ใช่ใน body ของ effect) — loading เริ่มเป็น true อยู่แล้ว
  const load = useCallback(() => {
    getTryOnRateLimit()
      .then((c) => {
        apply(c);
        setLoadError(null);
      })
      .catch((err) => {
        console.error("Failed to load try-on rate limit:", err);
        setLoadError("ไม่สามารถโหลดค่า Rate Limit ได้");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const retry = () => {
    setLoading(true);
    load();
  };

  const dailyOk = isInt(dailyLimit, 0, DAILY_LIMIT_MAX);
  const pendingOk = isInt(maxPending, 1, MAX_PENDING_MAX);
  const dirty =
    !!saved &&
    (enabled !== saved.limit_enabled ||
      dailyLimit !== String(saved.daily_limit) ||
      maxPending !== String(saved.max_pending));

  const handleSave = async () => {
    if (!dailyOk || !pendingOk) return;
    try {
      setSaving(true);
      apply(
        await saveTryOnRateLimit({
          limit_enabled: enabled,
          daily_limit: Number(dailyLimit),
          max_pending: Number(maxPending),
        })
      );
      setToast({ message: "บันทึก Rate Limit แล้ว", tone: "success" });
    } catch (err) {
      console.error("Failed to save try-on rate limit:", err);
      setToast({ message: "บันทึกไม่สำเร็จ กรุณาลองใหม่", tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 text-left sm:p-6">
      <h2 className="text-base font-bold text-stone-900 sm:text-lg">AI Rate Limit</h2>
      <p className="mt-1 text-sm text-stone-500">
        จำกัดจำนวนรูปที่ผู้ใช้ 1 บัญชี gen ได้ต่อวัน (รีเซ็ตเที่ยงคืนเวลาไทย)
        ภาพที่ได้จากแคช, งานที่ล้มเหลว และภาพที่คืนโควตาแล้วจะไม่ถูกนับ
        ส่วนบัญชีที่ต้องการโควตาพิเศษหรือ Unlimited ตั้งได้ที่หน้า User Management
      </p>

      {loading && <p className="py-6 text-sm text-stone-400">กำลังโหลด...</p>}

      {!loading && loadError && (
        <p className="py-6 text-sm text-red-600">
          {loadError}{" "}
          <Button variant="outline" size="sm" className="ml-2" onClick={retry}>
            ลองใหม่
          </Button>
        </p>
      )}

      {!loading && !loadError && (
        <div className="mt-5 space-y-5">
          <Switch
            checked={enabled}
            onChange={setEnabled}
            label={enabled ? "เปิดการจำกัดโควตารายวัน" : "ปิดการจำกัด (ทุกคน gen ได้ไม่จำกัด)"}
          />

          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <label className="flex flex-col gap-1 text-sm text-stone-700">
              โควตาต่อบัญชีต่อวัน (รูป)
              <input
                type="number"
                min={0}
                max={DAILY_LIMIT_MAX}
                step={1}
                value={dailyLimit}
                disabled={!enabled}
                onChange={(e) => setDailyLimit(e.target.value)}
                aria-invalid={enabled && !dailyOk}
                className={inputClass}
              />
              {!dailyOk && (
                <span className="text-xs text-red-600">กรอกจำนวนเต็ม 0–{DAILY_LIMIT_MAX}</span>
              )}
            </label>

            <label className="flex flex-col gap-1 text-sm text-stone-700">
              งานที่ประมวลผลพร้อมกันได้ (ต่อบัญชี)
              <input
                type="number"
                min={1}
                max={MAX_PENDING_MAX}
                step={1}
                value={maxPending}
                onChange={(e) => setMaxPending(e.target.value)}
                aria-invalid={!pendingOk}
                className={inputClass}
              />
              {!pendingOk && (
                <span className="text-xs text-red-600">กรอกจำนวนเต็ม 1–{MAX_PENDING_MAX}</span>
              )}
            </label>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="cream"
              loading={saving}
              disabled={!dirty || !pendingOk || !dailyOk}
              onClick={handleSave}
            >
              บันทึก
            </Button>
            {dirty && (
              <Button variant="ghost" disabled={saving} onClick={() => saved && apply(saved)}>
                ยกเลิกการแก้ไข
              </Button>
            )}
          </div>
        </div>
      )}

      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={closeToast} />
    </section>
  );
}

export default function System() {
  return (
    <div className="space-y-5">
      <header className="pb-2 text-left">
        <h1 className="text-xl font-bold text-stone-900">System</h1>
      </header>
      <AiRateLimitCard />
    </div>
  );
}
