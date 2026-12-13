import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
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
import { DEFAULT_ALERT_CONFIG, getAlertConfig, saveAlertConfig } from "../../services/SuperAdmin/alertService";
import type { AlertConfig } from "../../types/alert";

const isInt = (v: string, min: number, max: number) => {
  const n = Number(v);
  return v.trim() !== "" && Number.isInteger(n) && n >= min && n <= max;
};

// ไอคอนเส้นบาง (stroke) ขนาด 24 — ชุดเดียวกับ Dashboard
const ICONS = {
  bolt: "M13 3.5 5 13.5h6.5L10.5 20.5l8.5-10h-6.5L13 3.5Z",
  clock: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2",
  check: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM8.25 12.25l2.5 2.5 5-5.5",
  user: "M18 19.5v-1.25A3.75 3.75 0 0 0 14.25 14.5h-4.5A3.75 3.75 0 0 0 6 18.25v1.25M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  alert: "M12 8.5v4.5M12 16.25v.25M10.3 4.2 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.2a2 2 0 0 0-3.4 0Z",
  image: "M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5ZM3.5 15.5l4.5-4.5 4 4 2.5-2.5 6 6M15.5 9.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  layers: "m12 4 8.5 4.5L12 13 3.5 8.5 12 4ZM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5",
};

function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

function StatusPill({ on }: { on: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
        on ? "bg-[#E8F0DE] text-[#4F6B2E] ring-[#C9DAB2]" : "bg-sand-100 text-sand-600 ring-sand-200"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-[#6B8F3E]" : "bg-sand-400"}`} />
      {on ? "กำลังจำกัดโควตา" : "ไม่จำกัด"}
    </span>
  );
}

function NoteItem({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <Icon d={icon} className="mt-[3px] h-3.5 w-3.5 shrink-0 text-admin-600" />
      <span>{children}</span>
    </li>
  );
}

function NumberField({
  icon,
  title,
  hint,
  unit,
  min,
  max,
  value,
  onChange,
  disabled = false,
  invalid,
  errorText,
}: {
  icon: string;
  title: string;
  hint: string;
  unit: string;
  min: number;
  max: number;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  invalid: boolean;
  errorText: string;
}) {
  const showError = invalid;
  return (
    <label
      className={`flex flex-col rounded-xl border bg-white p-4 transition ${
        showError ? "border-[#E3A898]" : "border-line hover:border-admin-200"
      } ${disabled ? "opacity-60" : ""}`}
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-sand-900">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sand-100 text-sand-700">
          <Icon d={icon} className="h-4 w-4" />
        </span>
        {title}
      </span>
      <span className="mt-1 text-xs text-sand-500">{hint}</span>
      <span className="mt-3 flex items-center gap-2">
        <input
          type="number"
          min={min}
          max={max}
          step={1}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={showError}
          className="w-28 rounded-xl border border-line bg-white px-3 py-2 text-lg font-bold tabular-nums text-sand-900 focus:border-admin-300 focus:outline-none focus:ring-2 focus:ring-admin-200 disabled:cursor-not-allowed disabled:bg-sand-50 disabled:text-sand-400"
        />
        <span className="text-sm text-sand-500">{unit}</span>
      </span>
      {showError ? (
        <span className="mt-1.5 text-xs text-[#B4452F]">{errorText}</span>
      ) : (
        <span className="mt-1.5 text-xs text-sand-400">
          ช่วงที่ตั้งได้ {min}–{max}
        </span>
      )}
    </label>
  );
}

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

  const fieldsInvalid = !dailyOk || !pendingOk;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-admin-400 via-admin-300 to-transparent"
      />

      {/* หัวการ์ด */}
      <div className="flex flex-col gap-4 px-5 pt-6 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-admin-100 to-admin-200 text-admin-700 ring-1 ring-inset ring-admin-200">
            <Icon d={ICONS.bolt} className="h-5 w-5" />
          </span>
          <div>
            <h2 className="m-0 text-base font-bold tracking-tight text-sand-900 sm:text-lg">
              AI Rate Limit
            </h2>
            <p className="mt-0.5 text-sm text-sand-500">
              จำกัดจำนวนรูปที่ผู้ใช้ 1 บัญชี gen ได้ต่อวัน
            </p>
          </div>
        </div>
        {!loading && !loadError && saved && <StatusPill on={saved.limit_enabled} />}
      </div>

      {/* หมายเหตุการนับโควตา */}
      <ul className="mx-5 mt-5 space-y-1.5 rounded-xl border border-admin-100 bg-admin-50/60 px-4 py-3 text-[13px] leading-relaxed text-sand-700 sm:mx-6">
        <NoteItem icon={ICONS.clock}>รีเซ็ตโควตาทุกเที่ยงคืนตามเวลาไทย</NoteItem>
        <NoteItem icon={ICONS.check}>
          ภาพที่ได้จากแคช งานที่ล้มเหลว และภาพที่คืนโควตาแล้ว จะไม่ถูกนับ
        </NoteItem>
        <NoteItem icon={ICONS.user}>
          บัญชีที่ต้องการโควตาพิเศษหรือ Unlimited ตั้งได้ที่หน้า{" "}
          <Link
            to="/superadmin/user-management"
            className="font-semibold text-admin-700 underline decoration-admin-300 underline-offset-2 hover:text-admin-800"
          >
            User Management
          </Link>
        </NoteItem>
      </ul>

      {loading && (
        <div className="space-y-4 px-5 py-6 sm:px-6" aria-label="กำลังโหลด">
          <span className="block h-14 animate-pulse rounded-xl bg-sand-100" />
          <div className="grid gap-4 sm:grid-cols-2">
            <span className="block h-32 animate-pulse rounded-xl bg-sand-100" />
            <span className="block h-32 animate-pulse rounded-xl bg-sand-100" />
          </div>
        </div>
      )}

      {!loading && loadError && (
        <div className="mx-5 my-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F0CFC4] bg-[#FBEFEA] px-4 py-3 sm:mx-6">
          <p className="flex items-center gap-2 text-sm text-[#B4452F]">
            <Icon d={ICONS.alert} className="h-4 w-4" />
            {loadError}
          </p>
          <Button variant="outline" size="sm" onClick={retry}>
            ลองใหม่
          </Button>
        </div>
      )}

      {!loading && !loadError && (
        <>
          <div className="space-y-4 px-5 py-6 sm:px-6">
            {/* สวิตช์เปิด/ปิด */}
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-sand-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-sand-900">จำกัดโควตารายวัน</p>
                <p className="mt-0.5 text-xs text-sand-500">
                  {enabled
                    ? "ผู้ใช้แต่ละบัญชี gen ได้ไม่เกินโควตาที่กำหนดต่อวัน"
                    : "ปิดอยู่ — ทุกบัญชี gen ได้ไม่จำกัด"}
                </p>
              </div>
              <Switch
                checked={enabled}
                onChange={setEnabled}
                color="sage"
                label={enabled ? "เปิด" : "ปิด"}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                icon={ICONS.image}
                title="โควตาต่อบัญชีต่อวัน"
                hint="จำนวนรูปที่ gen ได้สูงสุดต่อวัน"
                unit="รูป / วัน"
                min={0}
                max={DAILY_LIMIT_MAX}
                value={dailyLimit}
                onChange={setDailyLimit}
                disabled={!enabled}
                invalid={!dailyOk}
                errorText={`กรอกจำนวนเต็ม 0–${DAILY_LIMIT_MAX}`}
              />
              <NumberField
                icon={ICONS.layers}
                title="งานที่ประมวลผลพร้อมกันได้"
                hint="จำนวนงาน gen ที่รอผลพร้อมกันได้ต่อบัญชี"
                unit="งาน"
                min={1}
                max={MAX_PENDING_MAX}
                value={maxPending}
                onChange={setMaxPending}
                invalid={!pendingOk}
                errorText={`กรอกจำนวนเต็ม 1–${MAX_PENDING_MAX}`}
              />
            </div>
          </div>

          {/* แถบปุ่มบันทึก */}
          <div className="flex flex-col-reverse gap-3 border-t border-line bg-sand-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs text-sand-500">
              {dirty ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-admin-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-admin-500" />
                  มีการแก้ไขที่ยังไม่ได้บันทึก
                </span>
              ) : (
                "การเปลี่ยนแปลงมีผลทันทีหลังบันทึก"
              )}
            </p>
            <div className="flex items-center justify-end gap-2">
              {dirty && (
                <Button variant="ghost" disabled={saving} onClick={() => saved && apply(saved)}>
                  ยกเลิกการแก้ไข
                </Button>
              )}
              <Button
                variant="cream"
                loading={saving}
                disabled={!dirty || fieldsInvalid}
                onClick={handleSave}
              >
                บันทึก
              </Button>
            </div>
          </div>
        </>
      )}

      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={closeToast} />
    </section>
  );
}

const ALERT_FIELDS: Array<{ key: Exclude<keyof AlertConfig, "enabled">; label: string; unit: string; min: number }> = [
  { key: "flood_per_min", label: "ยิง API ต่อบัญชี/IP", unit: "ครั้ง/นาที", min: 1 },
  { key: "auth_fail_per_5min", label: "เข้าสู่ระบบล้มเหลวต่อ IP", unit: "ครั้ง/5 นาที", min: 1 },
  { key: "ai_fail_per_hour", label: "Try-on ล้มเหลวรวม", unit: "ครั้ง/ชม.", min: 1 },
  { key: "ai_cost_per_day", label: "ต้นทุน AI รวม (0 = ปิด)", unit: "ต่อ 24 ชม.", min: 0 },
];

// เกณฑ์การแจ้งเตือน — เกินแล้วสร้างรายการในหน้า Alerts
function AlertThresholdCard() {
  const [saved, setSaved] = useState<AlertConfig | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const apply = (c: AlertConfig) => {
    setSaved(c);
    setEnabled(c.enabled);
    setForm(Object.fromEntries(ALERT_FIELDS.map((f) => [f.key, String(c[f.key])])));
  };

  useEffect(() => {
    getAlertConfig()
      .then(apply)
      .catch((err) => {
        console.error("Failed to load alert config:", err);
        setLoadError("ไม่สามารถโหลดเกณฑ์การแจ้งเตือนได้");
      })
      .finally(() => setLoading(false));
  }, []);

  const valid = ALERT_FIELDS.every((f) => isInt(form[f.key] ?? "", f.min, 1_000_000));
  const dirty =
    !!saved &&
    (enabled !== saved.enabled || ALERT_FIELDS.some((f) => form[f.key] !== String(saved[f.key])));

  // กรอกค่าเริ่มต้นลงฟอร์มเท่านั้น — ยังไม่บันทึกจนกว่าจะกด "บันทึก"
  const resetToDefaults = () => {
    setEnabled(DEFAULT_ALERT_CONFIG.enabled);
    setForm(Object.fromEntries(ALERT_FIELDS.map((f) => [f.key, String(DEFAULT_ALERT_CONFIG[f.key])])));
  };
  const isDefault =
    enabled === DEFAULT_ALERT_CONFIG.enabled &&
    ALERT_FIELDS.every((f) => form[f.key] === String(DEFAULT_ALERT_CONFIG[f.key]));

  const handleSave = async () => {
    if (!valid) return;
    try {
      setSaving(true);
      apply(
        await saveAlertConfig({
          enabled,
          ...(Object.fromEntries(ALERT_FIELDS.map((f) => [f.key, Number(form[f.key])])) as Omit<AlertConfig, "enabled">),
        })
      );
      setToast({ message: "บันทึกเกณฑ์การแจ้งเตือนแล้ว", tone: "success" });
    } catch (err) {
      console.error("Failed to save alert config:", err);
      setToast({ message: "บันทึกไม่สำเร็จ กรุณาลองใหม่", tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-line bg-white text-left shadow-card">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-admin-400 via-admin-300 to-transparent"
      />
      <div className="flex items-start justify-between gap-4 px-5 pt-6 sm:px-6">
        <div>
          <h2 className="m-0 text-base font-semibold text-sand-900">เกณฑ์การแจ้งเตือนระบบ</h2>
          <p className="mt-1 text-sm text-sand-500">
            เมื่อเกินเกณฑ์จะสร้างรายการที่หน้า{" "}
            <Link to="/superadmin/alerts" className="font-medium text-admin-700 hover:underline">
              Alerts
            </Link>{" "}
            (แจ้งเตือนอย่างเดียว ไม่บล็อกผู้ใช้อัตโนมัติ)
          </p>
        </div>
        <Switch checked={enabled} onChange={setEnabled} />
      </div>

      <div className="px-5 pb-6 pt-5 sm:px-6">
        {loading && <p className="text-sm text-sand-500">กำลังโหลด...</p>}
        {loadError && <p className="text-sm text-[#B4452F]">{loadError}</p>}
        {!loading && !loadError && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ALERT_FIELDS.map((f) => {
                const ok = isInt(form[f.key] ?? "", f.min, 1_000_000);
                return (
                  <label key={f.key} className="flex flex-col text-sm text-sand-700">
                    <span className="mb-1.5 font-medium">{f.label}</span>
                    <span className="flex items-center gap-2">
                      <input
                        type="number"
                        min={f.min}
                        value={form[f.key] ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                        className={`w-28 rounded-lg border px-3 py-2 text-sm ${ok ? "border-line" : "border-[#B4452F]"}`}
                      />
                      <span className="text-sand-500">{f.unit}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" disabled={isDefault || saving} onClick={resetToDefaults}>
                รีเซ็ตเป็นค่าเริ่มต้น
              </Button>
              <Button onClick={handleSave} disabled={!dirty || !valid || saving} loading={saving}>
                บันทึก
              </Button>
            </div>
          </>
        )}
      </div>
      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={closeToast} />
    </section>
  );
}

export default function System() {
  return (
    <div className="space-y-6 text-left">
      <header className="pb-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-admin-600">
          System Settings
        </p>
        <h1 className="m-0 mt-1 text-[26px] font-bold leading-tight tracking-tight text-sand-900">
          ตั้งค่าระบบ
        </h1>
        <p className="mt-1 text-sm text-sand-500">
          ปรับค่าการทำงานของแพลตฟอร์มที่มีผลกับผู้ใช้ทุกคน
        </p>
      </header>
      <AiRateLimitCard />
      <AlertThresholdCard />
    </div>
  );
}
