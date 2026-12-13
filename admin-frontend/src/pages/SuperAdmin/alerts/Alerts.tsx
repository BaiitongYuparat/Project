import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { banOutline } from "ionicons/icons";
import { useDispatch } from "react-redux";

import { getAlerts, updateAlertStatus } from "../../../services/SuperAdmin/alertService";
import type {
  AlertSeverity,
  AlertStatus,
  AlertType,
  SystemAlert,
} from "../../../types/alert";
import { fetchPendingCounts } from "../../../store/pendingRequestsSlice";
import type { AppDispatch } from "../../../store/store";
import Button from "../../../components/Button";
import ConfirmModal from "../../../components/ConfirmModal";
import Toast from "../../../components/Toast";
import { updateUserStatus } from "../../../services/userService";

const PAGE_SIZE = 20;

const formatDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "medium" }) : "-";

const TYPE_LABEL: Record<AlertType, string> = {
  API_FLOOD: "ยิง API ถี่ผิดปกติ",
  AUTH_FAILURE: "เข้าสู่ระบบล้มเหลวซ้ำ",
  AI_ERROR_SPIKE: "AI ล้มเหลวพุ่ง",
  AI_COST_SPIKE: "ต้นทุน AI สูง",
  BRAND_STORE_URL_CHANGED: "ร้านเปลี่ยนเว็บไซต์",
};

const STATUS_TABS: Array<{ key: AlertStatus | "ALL"; label: string }> = [
  { key: "NEW", label: "ใหม่" },
  { key: "RESOLVED", label: "รับทราบ" },
  { key: "ALL", label: "ทั้งหมด" },
];

const SEVERITY_STYLE: Record<AlertSeverity, { label: string; className: string }> = {
  CRITICAL: { label: "วิกฤต", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  WARN: { label: "เตือน", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  INFO: { label: "ข้อมูล", className: "bg-sky-50 text-sky-700 ring-sky-200" },
};

const STATUS_LABEL: Record<AlertStatus, string> = {
  NEW: "ใหม่",
  ACKNOWLEDGED: "รับทราบแล้ว", // แถวเก่า (เลิกใช้)
  RESOLVED: "รับทราบ",
};

function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const s = SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.WARN;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${s.className}`}
    >
      {s.label}
    </span>
  );
}

// ปุ่มลัดไปหน้าที่ใช้แก้ปัญหาตามประเภทของ alert (ไม่มีบัญชีต้นเหตุ → ไม่มีปุ่มระงับ)
const QUICK_LINKS: Partial<Record<AlertType, { label: string; to: string }>> = {
  AI_ERROR_SPIKE: { label: "ตรวจ/ปรับ Provider ที่ System", to: "/superadmin/system" },
  AI_COST_SPIKE: { label: "ปรับโควตา/เกณฑ์ที่ System", to: "/superadmin/system" },
};

const alertUser = (alert: SystemAlert) => {
  const d = alert.detail ?? {};
  const id = typeof d.user_id === "string" ? d.user_id : null;
  const email = typeof d.user_email === "string" ? d.user_email : null;
  return id ? { id, label: email ?? id } : null;
};

// แสดงรายละเอียดต้นเหตุ (ip / บัญชี / endpoint) ที่ backend แนบมาใน detail
function DetailLine({ alert }: { alert: SystemAlert }) {
  const d = alert.detail ?? {};
  const parts: string[] = [];
  if (d.ip) parts.push(`IP ${String(d.ip)}`);
  if (d.endpoint) parts.push(String(d.endpoint));
  if (d.window_sec) parts.push(`ช่วง ${Number(d.window_sec) / 60} นาที`);
  const userId = typeof d.user_id === "string" ? d.user_id : null;
  const email = typeof d.user_email === "string" ? d.user_email : null;

  return (
    <p className="mt-1 text-xs text-sand-500">
      {parts.join(" · ")}
      {userId && (
        <>
          {parts.length > 0 && " · "}
          <Link
            to={`/superadmin/user-management?search=${encodeURIComponent(email ?? userId)}`}
            className="font-medium text-admin-700 underline-offset-2 hover:underline"
          >
            {email ?? userId} — ดู/ระงับที่หน้า User Management
          </Link>
        </>
      )}
    </p>
  );
}

export default function Alerts() {
  const dispatch = useDispatch<AppDispatch>();
  const [status, setStatus] = useState<AlertStatus | "ALL">("NEW");
  const [severity, setSeverity] = useState<AlertSeverity | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<SystemAlert[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const navigate = useNavigate();
  const [suspendTarget, setSuspendTarget] = useState<{ id: string; label: string } | null>(null);
  const [suspending, setSuspending] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const load = useCallback(() => {
    getAlerts({ status, severity, page, pageSize: PAGE_SIZE })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        setError(null);
      })
      .catch((err) => {
        console.error("Failed to load alerts:", err);
        setError("ไม่สามารถโหลดรายการแจ้งเตือนได้");
      })
      .finally(() => setLoading(false));
  }, [status, severity, page]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const changeFilter = (fn: () => void) => {
    setLoading(true);
    setPage(1);
    fn();
  };

  const act = async (id: string, next: "RESOLVED") => {
    try {
      setBusyId(id);
      await updateAlertStatus(id, next);
      await Promise.all([load(), dispatch(fetchPendingCounts())]);
    } catch (err) {
      console.error("Failed to update alert:", err);
      setError("อัปเดตสถานะไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusyId(null);
    }
  };

  const confirmSuspend = async () => {
    if (!suspendTarget) return;
    try {
      setSuspending(true);
      await updateUserStatus(suspendTarget.id, "suspended");
      setToast({ message: `ระงับบัญชี ${suspendTarget.label} แล้ว`, tone: "success" });
      setSuspendTarget(null);
    } catch (err) {
      console.error("Failed to suspend user:", err);
      setToast({ message: "ระงับบัญชีไม่สำเร็จ กรุณาลองใหม่", tone: "error" });
    } finally {
      setSuspending(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6 text-left">
      <header className="pb-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-admin-600">
          System Alerts
        </p>
        <h1 className="m-0 mt-1 text-[26px] font-bold leading-tight tracking-tight text-sand-900">
          แจ้งเตือนระบบ
        </h1>
        <p className="mt-1 text-sm text-sand-500">
          เหตุการณ์ผิดปกติที่ระบบตรวจพบ เช่น ยิง API ถี่ผิดปกติ เข้าสู่ระบบล้มเหลวซ้ำ หรือ AI ล้มเหลว/ต้นทุนพุ่ง
          — ปรับเกณฑ์ได้ที่หน้า{" "}
          <Link to="/superadmin/system" className="font-medium text-admin-700 hover:underline">
            System
          </Link>
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => changeFilter(() => setStatus(t.key))}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                status === t.key
                  ? "bg-admin-500 text-[#2A1F1A]"
                  : "bg-white text-sand-600 ring-1 ring-inset ring-line hover:bg-sand-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <select
          value={severity}
          onChange={(e) => changeFilter(() => setSeverity(e.target.value as AlertSeverity | "ALL"))}
          className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm text-sand-700"
          aria-label="กรองตามระดับ"
        >
          <option value="ALL">ทุกระดับ</option>
          <option value="CRITICAL">วิกฤต</option>
          <option value="WARN">เตือน</option>
          <option value="INFO">ข้อมูล</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        {loading ? (
          <p className="px-6 py-10 text-center text-sm text-sand-500">กำลังโหลด...</p>
        ) : items.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-sand-500">ไม่มีรายการแจ้งเตือน</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={a.severity} />
                    <span className="text-xs text-sand-500">{TYPE_LABEL[a.type] ?? a.type}</span>
                    {a.count > 1 && (
                      <span className="rounded-full bg-sand-100 px-2 py-0.5 text-xs font-medium text-sand-600">
                        เกิดซ้ำ {a.count} ครั้ง
                      </span>
                    )}
                    <span className="text-xs text-sand-400">{STATUS_LABEL[a.status]}</span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-sand-900">{a.title}</p>
                  <DetailLine alert={a} />
                  <p className="mt-1 text-xs text-sand-400">
                    ครั้งแรก {formatDateTime(a.first_seen_at)} · ล่าสุด {formatDateTime(a.last_seen_at)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-start gap-2 sm:justify-end">
                  {alertUser(a) && (
                    <Button
                      variant="danger-outline"
                      size="sm"
                      onClick={() => setSuspendTarget(alertUser(a))}
                    >
                      ระงับบัญชี
                    </Button>
                  )}
                  {QUICK_LINKS[a.type] && (
                    <Button
                      variant="cream-outline"
                      size="sm"
                      onClick={() => navigate(QUICK_LINKS[a.type]!.to)}
                    >
                      {QUICK_LINKS[a.type]!.label}
                    </Button>
                  )}
                  {a.status !== "RESOLVED" && (
                    <Button disabled={busyId === a.id} onClick={() => act(a.id, "RESOLVED")}>
                      รับทราบ
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm text-sand-600">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ก่อนหน้า
          </Button>
          <span>
            หน้า {page} / {totalPages}
          </span>
          <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            ถัดไป
          </Button>
        </div>
      )}

      <ConfirmModal
        open={!!suspendTarget}
        title="ระงับบัญชีผู้ใช้"
        message={
          <>
            ต้องการระงับบัญชี <span className="font-medium">{suspendTarget?.label}</span> ใช่หรือไม่
            ผู้ใช้จะเข้าใช้งานไม่ได้จนกว่าจะปลดระงับที่หน้า User Management
          </>
        }
        icon={banOutline}
        confirmLabel="ระงับบัญชี"
        loadingLabel="กำลังระงับ..."
        tone="cream"
        loading={suspending}
        onConfirm={confirmSuspend}
        onCancel={() => setSuspendTarget(null)}
      />
      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={closeToast} />
    </div>
  );
}
