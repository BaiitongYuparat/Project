import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  getDashboardStats,
  type DashboardBucket,
  type DashboardRange,
  type DashboardStats,
} from "../../services/SuperAdmin/dashboardService";

// ภาพรวมแพลตฟอร์ม — Super Admin เห็นสถิติการใช้งานและรายชื่อร้านค้าทั้งหมดในหน้าเดียว

const RANGE_TABS: { value: DashboardRange; label: string }[] = [
  { value: "day", label: "รายวัน" },
  { value: "week", label: "รายสัปดาห์" },
  { value: "month", label: "รายเดือน" },
  { value: "year", label: "รายปี" },
  { value: "custom", label: "กำหนดเอง" },
];

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

// index = getUTCDay() (0 = อาทิตย์)
const THAI_WEEKDAYS_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

const STATUS_META: Record<string, { label: string; className: string }> = {
  APPROVED: { label: "พร้อมใช้งาน", className: "bg-[#E8F0DE] text-[#4F6B2E]" },
  PENDING: { label: "รอตรวจสอบ", className: "bg-[#F7E8D2] text-[#8D6428]" },
  REJECTED: { label: "ระงับการใช้งาน", className: "bg-[#F7DFD6] text-[#B4452F]" },
};

const PAGE_SIZE = 5;

const pad2 = (n: number) => String(n).padStart(2, "0");

// แปลง "YYYY-MM-DD" เป็น Date แบบ UTC เพื่อไม่ให้วันเลื่อนตาม timezone ของเบราว์เซอร์
const parseIsoDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

const toLocalIso = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const daysAgoLocalIso = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalIso(d);
};

const formatNumber = (n: number) => n.toLocaleString("th-TH");

 const USD_TO_THB = Number(import.meta.env.VITE_USD_TO_THB) || 36;
 const formatThb = (usd: number) => {
   const n = usd * USD_TO_THB;
   const digits = n > 0 && n < 1 ? 4 : 2;
   return `฿${n.toLocaleString("th-TH", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
 };

const formatSeconds = (ms: number | null) =>
  ms === null ? "—" : `${(ms / 1000).toLocaleString("th-TH", { maximumFractionDigits: 1 })} วิ`;

const buddhistYear = (d: Date) => d.getUTCFullYear() + 543;

// "12–18 ต.ค. 2569" / "พ.ย. 2568 – ต.ค. 2569" / "2564 – 2569"
const formatRangeLabel = (
  fromIso: string,
  toIso: string,
  unit: DashboardBucket
) => {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);

  if (unit === "year") {
    return buddhistYear(a) === buddhistYear(b)
      ? String(buddhistYear(b))
      : `${buddhistYear(a)} – ${buddhistYear(b)}`;
  }

  if (unit === "month") {
    const aLabel = `${THAI_MONTHS_SHORT[a.getUTCMonth()]} ${buddhistYear(a)}`;
    const bLabel = `${THAI_MONTHS_SHORT[b.getUTCMonth()]} ${buddhistYear(b)}`;
    return aLabel === bLabel ? bLabel : `${aLabel} – ${bLabel}`;
  }

  // day / week
  if (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth()
  ) {
    return `${a.getUTCDate()}–${b.getUTCDate()} ${THAI_MONTHS_SHORT[b.getUTCMonth()]} ${buddhistYear(b)}`;
  }

  return `${a.getUTCDate()} ${THAI_MONTHS_SHORT[a.getUTCMonth()]} – ${b.getUTCDate()} ${THAI_MONTHS_SHORT[b.getUTCMonth()]} ${buddhistYear(b)}`;
};

// label ใต้แท่งกราฟ
const formatBucketLabel = (iso: string, unit: DashboardBucket) => {
  const d = parseIsoDate(iso);
  if (unit === "day") return THAI_WEEKDAYS_SHORT[d.getUTCDay()];
  if (unit === "month") return THAI_MONTHS_SHORT[d.getUTCMonth()];
  if (unit === "year") return String(buddhistYear(d));
  return `${d.getUTCDate()} ${THAI_MONTHS_SHORT[d.getUTCMonth()]}`;
};

type StatTone = "neutral" | "gold" | "green" | "red";

const TONE_META: Record<StatTone, { icon: string; value: string; bar: string }> = {
  neutral: { icon: "bg-[#F1EADC] text-[#5F5144]", value: "text-[#3B2C25]", bar: "from-[#D9CCB6] to-transparent" },
  gold: { icon: "bg-admin-100 text-admin-700", value: "text-admin-800", bar: "from-admin-400 to-transparent" },
  green: { icon: "bg-[#E8F0DE] text-[#4F6B2E]", value: "text-[#4F6B2E]", bar: "from-[#9DB57A] to-transparent" },
  red: { icon: "bg-[#F7DFD6] text-[#B4452F]", value: "text-[#B4452F]", bar: "from-[#D98A75] to-transparent" },
};

// ไอคอนเส้นบาง (stroke) ขนาด 20 — ใช้ในการ์ดสถิติ
const ICON_PATHS: Record<string, string> = {
  store: "M3.5 8.5 5 4h14l1.5 4.5M3.5 8.5h17M3.5 8.5v1a2.75 2.75 0 0 0 5.5 0v-1m0 1a2.75 2.75 0 0 0 5.5 0m0 0v-1m0 1a2.75 2.75 0 0 0 5.5 0v-1M5 12.5V20h14v-7.5M10 20v-4.5h4V20",
  users: "M16 19v-1.5A3.5 3.5 0 0 0 12.5 14h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.25 3.25 0 0 1 0 6.2",
  spark: "M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9L12 3.5ZM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z",
  alert: "M12 8.5v4.5M12 16.25v.25M10.3 4.2 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.2a2 2 0 0 0-3.4 0Z",
  coin: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM14.75 9.25c-.4-.9-1.5-1.5-2.75-1.5-1.65 0-2.75.85-2.75 2s1.1 1.7 2.75 2 2.75.85 2.75 2-1.1 2-2.75 2c-1.25 0-2.35-.6-2.75-1.5M12 6.25v1.5M12 16.25v1.5",
  image: "M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5ZM3.5 15.5l4.5-4.5 4 4 2.5-2.5 6 6M15.5 9.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  check: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM8.25 12.25l2.5 2.5 5-5.5",
  bolt: "M13 3.5 5 13.5h6.5L10.5 20.5l8.5-10h-6.5L13 3.5Z",
};

function StatIcon({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

function StatCard({
  title,
  value,
  icon,
  tone = "neutral",
  hint,
  loading = false,
}: {
  title: string;
  value: number | string;
  icon: keyof typeof ICON_PATHS;
  tone?: StatTone;
  hint?: string;
  loading?: boolean;
}) {
  const meta = TONE_META[tone];
  return (
    <div className="group relative overflow-hidden rounded-2xl bg-white px-5 py-5 border border-line shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-card-hover">
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${meta.bar}`}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-[#928474]">{title}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.icon}`}>
          <StatIcon name={icon} />
        </span>
      </div>
      {loading ? (
        <span className="mt-2 block h-9 w-24 animate-pulse rounded-lg bg-[#F1EADC]" />
      ) : (
        <p className={`mt-1 text-[28px] font-bold leading-9 tracking-tight tabular-nums ${meta.value}`}>
          {typeof value === "number" ? formatNumber(value) : value}
        </p>
      )}
      {hint && <p className="mt-1.5 text-xs text-[#A89A8A]">{hint}</p>}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? {
    label: status,
    className: "bg-[#F1EADB] text-[#928474]",
  };
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

// สร้างเลขหน้าแบบ 1 … 3 4 5 … 26
const buildPageList = (current: number, total: number) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const list = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);

  const withGaps: (number | "gap")[] = [];
  list.forEach((page, index) => {
    if (index > 0 && page - list[index - 1] > 1) withGaps.push("gap");
    withGaps.push(page);
  });
  return withGaps;
};

export default function Dashboard() {
  const [range, setRange] = useState<DashboardRange>("day");
  const [from, setFrom] = useState(() => daysAgoLocalIso(6));
  const [to, setTo] = useState(() => daysAgoLocalIso(0));

  const [data, setData] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"ALL" | "PENDING">("ALL");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await getDashboardStats(range, { from, to });
        if (!cancelled) setData(result);
      } catch (err) {
        console.error("Failed to fetch dashboard stats:", err);
        if (!cancelled) setError("ไม่สามารถโหลดสถิติการใช้งานได้");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [range, from, to]);

  const resetPage = () => setPage(1);

  const pendingCount = useMemo(
    () => (data?.brands ?? []).filter((b) => b.status === "PENDING").length,
    [data]
  );

  // กรอง/ค้นหาร้านค้าที่จะแสดงในตาราง
  const visibleBrands = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.brands ?? [])
      .filter((b) => filter === "ALL" || b.status === "PENDING")
      .filter(
        (b) =>
          !q ||
          b.brand_name.toLowerCase().includes(q) ||
          b.owner_name.toLowerCase().includes(q) ||
          (b.email ?? "").toLowerCase().includes(q)
      );
  }, [data, filter, query]);

  const totalPages = Math.max(1, Math.ceil(visibleBrands.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pagedBrands = visibleBrands.slice(startIdx, startIdx + PAGE_SIZE);
  const fromRow = visibleBrands.length === 0 ? 0 : startIdx + 1;
  const toRow = Math.min(startIdx + PAGE_SIZE, visibleBrands.length);

  const series = data?.series ?? [];
  const maxSeriesValue = Math.max(
    1,
    ...series.map((s) => Math.max(s.requests, s.success))
  );

  const totalSuccess = series.reduce((sum, s) => sum + s.success, 0);
  const totalRequests = data?.totals.requests ?? 0;
  const successRate = totalRequests > 0 ? (totalSuccess / totalRequests) * 100 : 0;
  const avgCost = totalSuccess > 0 ? (data?.totals.cost ?? 0) / totalSuccess : 0;

  const unit = data?.range.unit ?? "day";
  const rangeLabel = data
    ? formatRangeLabel(data.range.from, data.range.to, unit)
    : "—";

  return (
    <div className="text-left text-[#5F5144]">
      {/* Header + ช่วงเวลา */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-admin-600">
            Platform Overview
          </p>
          <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-[#3B2C25]">
            ภาพรวมแพลตฟอร์ม
          </h1>
          <p className="mt-1 text-sm text-[#928474]">
            ติดตามการใช้งานและดูแลร้านค้าทั้งหมดจากที่เดียว
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {/* ป้ายช่วงวันที่ปัจจุบัน */}
          <span className="inline-flex h-11 w-fit items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-[#3B2C25] shadow-[0_1px_2px_rgba(59,44,37,0.06)] ring-1 ring-inset ring-[#3B2C25]/10">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4 text-admin-600"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
              <path d="M8 3v4M16 3v4M3.5 10h17" />
            </svg>
            {rangeLabel}
          </span>

          {/* เลือกช่วงเวลา — segmented control */}
          <div
            role="group"
            aria-label="เลือกช่วงเวลา"
            className="inline-flex w-fit max-w-full overflow-x-auto rounded-full bg-[#F1EADC] p-1 ring-1 ring-inset ring-[#3B2C25]/[0.06]"
          >
            {RANGE_TABS.map((tab) => {
              const active = tab.value === range;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setRange(tab.value)}
                  aria-pressed={active}
                  className={`h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-300 ${
                    active
                      ? "bg-gradient-to-b from-[#4F3D34] to-[#3B2C25] font-medium text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.2),inset_0_1px_0_rgba(255,255,255,0.14)]"
                      : "text-[#8A7B6B] hover:bg-white/70 hover:text-[#3B2C25]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* เลือกช่วงวันที่เอง */}
      {range === "custom" && (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_1px_2px_rgba(59,44,37,0.05)] ring-1 ring-inset ring-[#3B2C25]/[0.08] sm:flex-row sm:items-center">
          <span className="text-sm font-medium text-[#8A7B6B]">ช่วงวันที่</span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              aria-label="วันที่เริ่มต้น"
              className="h-10 rounded-full border-0 bg-[#FAF6EE] px-4 text-sm text-[#3B2C25] ring-1 ring-inset ring-[#3B2C25]/10 transition hover:ring-[#3B2C25]/20 focus:outline-none focus:ring-2 focus:ring-admin-300"
            />
            <span className="text-sm text-[#B3A897]">—</span>
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              aria-label="วันที่สิ้นสุด"
              className="h-10 rounded-full border-0 bg-[#FAF6EE] px-4 text-sm text-[#3B2C25] ring-1 ring-inset ring-[#3B2C25]/10 transition hover:ring-[#3B2C25]/20 focus:outline-none focus:ring-2 focus:ring-admin-300"
            />
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-[#F7DFD6] bg-white px-4 py-3 text-sm text-[#B4452F]">
          {error}
        </div>
      )}

      {/* การ์ดตัวเลข 4 ใบ */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="ร้านค้าทั้งหมด"
          value={data?.totals.brands ?? 0}
          icon="store"
          loading={loading && !data}
        />
        <StatCard
          title="ผู้ใช้ที่ลองสินค้า"
          value={data?.totals.users ?? 0}
          icon="users"
          loading={loading && !data}
        />
        <StatCard
          title="คำขอลองสินค้า"
          value={data?.totals.requests ?? 0}
          icon="spark"
          tone="gold"
          loading={loading && !data}
        />
        <StatCard
          title="คำขอไม่สำเร็จ"
          value={data?.totals.failed ?? 0}
          icon="alert"
          tone="red"
          loading={loading && !data}
        />
      </div>

      {/* ต้นทุน AI และประสิทธิภาพ */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="ต้นทุน AI รวม"
          value={formatThb(data?.totals.cost ?? 0)}
          icon="coin"
          tone="gold"
          loading={loading && !data}
          hint="เฉพาะ Virtual Try-On · ไม่รวมค่า Gemini"
        />
        <StatCard
          title="ต้นทุนเฉลี่ยต่อภาพ"
          value={formatThb(avgCost)}
          icon="image"
          loading={loading && !data}
          hint="ต่อคำขอที่สำเร็จ"
        />
        <StatCard
          title="อัตราสำเร็จ"
          value={`${successRate.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`}
          icon="check"
          tone="green"
          loading={loading && !data}
          hint={`เวลาประมวลผลเฉลี่ย ${formatSeconds(data?.totals.avgDurationMs ?? null)}`}
        />
        <StatCard
          title="ผลที่คืนจากแคช"
          value={data?.totals.cacheHits ?? 0}
          icon="bolt"
          loading={loading && !data}
          hint="ไม่เสียค่า AI"
        />
      </div>

      {/* งานที่รอจัดการ + ต้นทุนตาม provider */}
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="rounded-2xl bg-white border border-line shadow-card p-5 xl:col-span-2">
          <h2 className="text-base font-bold text-[#3B2C25]">งานที่รอจัดการ</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "ร้านรอตรวจสอบ", count: data?.pending.brands ?? 0, to: "/superadmin/store-management" },
              { label: "คำร้องปลดระงับ", count: data?.pending.appeals ?? 0, to: "/superadmin/appeals" },
              { label: "ขอเปลี่ยนเจ้าของร้าน", count: data?.pending.ownerTransfers ?? 0, to: "/superadmin/owner-transfer-requests" },
              { label: "รายงานปัญหา AI", count: data?.pending.aiReports ?? 0, to: "/superadmin/ai-reports" },
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className={`group relative rounded-xl px-4 py-3 ring-1 ring-inset transition hover:-translate-y-0.5 ${
                  item.count > 0
                    ? "bg-[#FDF3EF] ring-[#F0CFC3] hover:bg-[#FBEAE3]"
                    : "bg-[#FBF7EC] ring-[#F1EADB] hover:bg-[#F5EFDF]"
                }`}
              >
                {item.count > 0 && (
                  <span className="absolute right-3 top-3 flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#D98A75] opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#B4452F]" />
                  </span>
                )}
                <p className="text-xs text-[#928474]">{item.label}</p>
                <p
                  className={`mt-1 text-2xl font-bold ${
                    item.count > 0 ? "text-[#B4452F]" : "text-[#3B2C25]"
                  }`}
                >
                  {formatNumber(item.count)}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white border border-line shadow-card p-5">
          <h2 className="text-base font-bold text-[#3B2C25]">ต้นทุนตาม Provider</h2>
          {(data?.byProvider.length ?? 0) === 0 ? (
            <p className="mt-4 text-sm text-[#928474]">ยังไม่มีการใช้งานในช่วงเวลานี้</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {data?.byProvider.map((p) => (
                <li key={p.provider} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="font-medium uppercase text-[#5F5144]">{p.provider}</span>
                  <span className="text-[#928474]">
                    {formatNumber(p.count)} ครั้ง ·{" "}
                    <span className="font-medium text-[#3B2C25]">{formatThb(p.cost)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* กราฟ + อันดับร้าน */}
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="rounded-2xl bg-white border border-line shadow-card p-5 xl:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-bold text-[#3B2C25]">
              การใช้งาน Virtual Try-On
            </h2>
            <Link
              to="/superadmin/ai-reports"
              className="whitespace-nowrap text-sm font-medium text-admin-700 underline-offset-4 transition hover:text-admin-800 hover:underline"
            >
              ดูรายงานทั้งหมด
            </Link>
          </div>

          {loading && !data ? (
            <div className="flex h-56 items-center justify-center text-sm text-[#928474]">
              กำลังโหลด...
            </div>
          ) : series.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-sm text-[#928474]">
              ยังไม่มีข้อมูลการใช้งานในช่วงเวลานี้
            </div>
          ) : (
            <>
              <div className="relative mt-6 h-48">
                {/* เส้นกริดแนวนอน */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="border-t border-dashed border-[#EFE7D8]" />
                  ))}
                </div>
                <div className="relative flex h-full items-end gap-2">
                  {series.map((point) => (
                    <div
                      key={point.date}
                      className="group flex h-full flex-1 items-end justify-center gap-1 rounded-lg transition-colors hover:bg-[#FBF7EC]"
                      title={`${point.date}: คำขอ ${formatNumber(point.requests)} · สำเร็จ ${formatNumber(point.success)} · ต้นทุน ${formatThb(point.cost)}`}
                    >
                      <div
                        style={{
                          // วัน/ช่วงที่ไม่มีข้อมูล = ไม่มีแท่ง (0%) ไม่ใช่แท่งจิ๋ว
                          height:
                            point.requests === 0
                              ? 0
                              : `${Math.max((point.requests / maxSeriesValue) * 100, 2)}%`,
                        }}
                        className="w-2.5 rounded-t-md bg-gradient-to-t from-admin-200 to-admin-300 transition-all duration-500 group-hover:from-admin-300 group-hover:to-admin-400 md:w-3.5"
                      />
                      <div
                        style={{
                          height:
                            point.success === 0
                              ? 0
                              : `${Math.max((point.success / maxSeriesValue) * 100, 2)}%`,
                        }}
                        className="w-2.5 rounded-t-md bg-gradient-to-t from-[#3B2C25] to-[#5A463B] transition-all duration-500 md:w-3.5"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-2 flex gap-2 border-t border-line pt-2">
                {series.map((point) => (
                  <span
                    key={point.date}
                    className="flex-1 text-center text-xs text-[#928474]"
                  >
                    {formatBucketLabel(point.date, unit)}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#928474]">
                <span className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-gradient-to-t from-admin-200 to-admin-300" />
                  คำขอลองสินค้า
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-gradient-to-t from-[#3B2C25] to-[#5A463B]" />
                  ประมวลผลสำเร็จ
                </span>
              </div>

              <p className="mt-3 text-xs text-[#928474]">
                ความสูงของแท่งเทียบกับค่าสูงสุดในช่วงเวลาที่เลือก · ไม่นับผลที่ได้จากแคช
              </p>
            </>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-line shadow-card p-5">
          <h2 className="text-base font-bold text-[#3B2C25]">
            ร้านค้าที่มีการใช้งานสูงสุด
          </h2>

          {(data?.topBrands.length ?? 0) === 0 ? (
            <p className="mt-6 text-sm text-[#928474]">
              ยังไม่มีการใช้งานในช่วงเวลานี้
            </p>
          ) : (
            <ol className="mt-4 divide-y divide-line">
              {data?.topBrands.map((brand, index) => (
                <li key={brand.id} className="flex items-center gap-3 py-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      index === 0
                        ? "bg-gradient-to-br from-admin-300 to-admin-500 text-[#3B2C25] shadow-[0_2px_8px_rgba(194,151,74,0.35)]"
                        : index < 3
                          ? "bg-admin-100 text-admin-800"
                          : "bg-[#F5F0E6] text-[#928474]"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-[#5F5144]">
                    {brand.brand_name}
                  </span>
                  <span className="text-sm font-medium text-[#3B2C25]">
                    {formatNumber(brand.count)}
                  </span>
                </li>
              ))}
            </ol>
          )}

          <p className="mt-4 border-t border-line pt-3 text-xs text-[#928474]">
            หน่วย: ครั้ง · ช่วงเวลาที่เลือก
          </p>
        </section>
      </div>

      {/* ตารางร้านค้า */}
      <section className="mt-4 rounded-2xl bg-white border border-line shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <h2 className="text-base font-bold text-[#3B2C25]">
            ภาพรวมร้านค้าทั้งหมด
          </h2>
          <Link
            to="/superadmin/store-management"
            className="text-sm font-medium text-admin-700 underline-offset-4 transition hover:text-admin-800 hover:underline"
          >
            ไปที่ Store Management
          </Link>
        </div>

        <div className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setFilter("ALL");
                resetPage();
              }}
              aria-pressed={filter === "ALL"}
              className={`h-9 rounded-full px-4 text-sm font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-300 ${
                filter === "ALL"
                  ? "bg-gradient-to-b from-[#4F3D34] to-[#3B2C25] text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.2),inset_0_1px_0_rgba(255,255,255,0.14)]"
                  : "bg-white text-[#5F5144] ring-1 ring-inset ring-[#3B2C25]/10 hover:text-[#3B2C25] hover:ring-[#3B2C25]/25"
              }`}
            >
              ทั้งหมด {formatNumber(data?.totals.brands ?? 0)}
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter("PENDING");
                resetPage();
              }}
              aria-pressed={filter === "PENDING"}
              className={`h-9 rounded-full px-4 text-sm font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-300 ${
                filter === "PENDING"
                  ? "bg-gradient-to-b from-[#4F3D34] to-[#3B2C25] text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.2),inset_0_1px_0_rgba(255,255,255,0.14)]"
                  : "bg-white text-[#5F5144] ring-1 ring-inset ring-[#3B2C25]/10 hover:text-[#3B2C25] hover:ring-[#3B2C25]/25"
              }`}
            >
              รอตรวจสอบ {String(pendingCount).padStart(2, "0")}
            </button>
          </div>

          <div className="relative flex-1">
            <svg
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#928474]"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="6" />
              <path d="M14 14l3.5 3.5" />
            </svg>
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                resetPage();
              }}
              placeholder="ค้นหาชื่อร้านค้า หรืออีเมล..."
              className="w-full rounded-full border border-line bg-white py-2.5 pl-11 pr-4 text-sm text-[#3B2C25] placeholder:text-[#B3A897] focus:outline-none focus:ring-2 focus:ring-admin-300"
            />
          </div>
        </div>

        {loading && !data ? (
          <div className="border-t border-line px-5 py-10 text-center text-sm text-[#928474]">
            กำลังโหลด...
          </div>
        ) : visibleBrands.length === 0 ? (
          <div className="border-t border-line px-5 py-10 text-center text-sm text-[#928474]">
            ไม่พบร้านค้าที่ตรงกับเงื่อนไข
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-y border-line bg-[#F5EFDF] text-xs text-[#928474]">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-normal">
                      ร้านค้า / ผู้ติดต่อ
                    </th>
                    <th scope="col" className="px-4 py-3 font-normal">
                      สถานะ
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-normal">
                      สินค้า
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-normal">
                      การลองสินค้า
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-normal">
                      ต้นทุน AI
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-normal">
                      จัดการ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedBrands.map((brand) => (
                    <tr
                      key={brand.id}
                      className="border-b border-line/70 last:border-0 hover:bg-[#FBF7EC]"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-[#3B2C25]">
                          {brand.brand_name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#928474]">
                          {brand.email ?? brand.owner_name}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={brand.status} />
                      </td>
                      <td className="px-4 py-4 text-right text-[#5F5144]">
                        {formatNumber(brand.products)}
                      </td>
                      <td className="px-4 py-4 text-right text-[#5F5144]">
                        {formatNumber(brand.tryons)}
                      </td>
                      <td className="px-4 py-4 text-right text-[#5F5144]">
                        {formatThb(brand.cost)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          to={`/superadmin/store-management/${brand.id}`}
                          className="text-sm font-medium text-admin-700 underline-offset-4 transition hover:text-admin-800 hover:underline"
                        >
                          แก้ไข
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[#928474]">
                แสดง {formatNumber(fromRow)}–{formatNumber(toRow)} จาก{" "}
                {formatNumber(visibleBrands.length)} ร้านค้า
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  aria-label="หน้าก่อนหน้า"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#5F5144] hover:bg-[#F7F1E3] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12.5 4.5L7 10l5.5 5.5" />
                  </svg>
                </button>

                {buildPageList(currentPage, totalPages).map((item, index) =>
                  item === "gap" ? (
                    <span
                      key={`gap-${index}`}
                      className="px-1 text-sm text-[#B3A897]"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      aria-current={item === currentPage ? "page" : undefined}
                      className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm transition ${
                        item === currentPage
                          ? "bg-gradient-to-b from-[#4F3D34] to-[#3B2C25] text-[#F7F1E6] shadow-[0_1px_2px_rgba(28,20,16,0.2),inset_0_1px_0_rgba(255,255,255,0.14)] font-medium"
                          : "bg-white text-[#5F5144] ring-1 ring-inset ring-[#3B2C25]/10 hover:text-[#3B2C25] hover:ring-[#3B2C25]/25"
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  aria-label="หน้าถัดไป"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#5F5144] hover:bg-[#F7F1E3] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M7.5 4.5L13 10l-5.5 5.5" />
                  </svg>
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}