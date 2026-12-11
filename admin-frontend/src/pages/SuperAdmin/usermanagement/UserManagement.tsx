import { useEffect, useMemo, useState } from "react";
import { getUsers, deleteUser, updateUserStatus } from "../../../services/userService";
import type { User } from "../../../types/user";
import Button from "../../../components/Button";
import TryOnQuotaModal from "./TryOnQuotaModal";
import { getTryOnRateLimit } from "../../../services/SuperAdmin/tryonConfigService";

const formatNumber = (n: number) => n.toLocaleString("th-TH");

type GenderKey = "male" | "female" | "other";

const GENDER_LABEL: Record<GenderKey, { label: string; className: string }> = {
    male: { label: "ชาย", className: "bg-sky-50 text-sky-700 ring-sky-200" },
    female: { label: "หญิง", className: "bg-pink-50 text-pink-700 ring-pink-200" },
    other: { label: "-", className: "bg-sand-100 text-sand-600 ring-sand-200" },
};

const USER_ROLE_LABEL: Record<"USER", { label: string; className: string }> = {
    USER: { label: "ผู้ใช้", className: "bg-sand-100 text-sand-600 ring-sand-200" },
};


function GenderBadge({ gender }: { gender?: string | null }) {
    const g = (gender ?? "").toLowerCase();
    const key: GenderKey = g === "male" || g === "female" ? g : "other";
    const s = GENDER_LABEL[key];
    return (
        <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${s.className}`}>
            {key === "other" ? gender || s.label : s.label}
        </span>
    );
}

function RoleBadge() {
    // ตาราง User เหลือเฉพาะ shopper — บัญชีผู้ดูแลอยู่ตาราง Admin (แยกตาราง/หน้า login)
    const s = USER_ROLE_LABEL.USER;
    return (
        <span className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${s.className}`}>
            {s.label}
        </span>
    );
}

function StatusBadge({ status }: { status?: string | null }) {
    const suspended = status === "suspended";
    return (
        <span
            className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${suspended
                ? "bg-red-50 text-red-700 ring-red-200"
                : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                }`}
        >
            {suspended ? "ถูกระงับ" : "ใช้งานปกติ"}
        </span>
    );
}

// สรุปโควตา gen รูปของบัญชี: Unlimited / กำหนดเอง / ค่ากลาง
function QuotaBadge({ user, defaultLimit }: { user: User; defaultLimit: number | null }) {
    let label: string;
    let className = "bg-stone-100 text-stone-600 ring-stone-200";
    if (user.tryon_unlimited) {
        label = "Unlimited";
        className = "bg-violet-50 text-violet-700 ring-violet-200";
    } else if (user.daily_limit_override != null) {
        label = `${user.daily_limit_override}/วัน (กำหนดเอง)`;
        className = "bg-amber-50 text-amber-700 ring-amber-200";
    } else {
        label = defaultLimit !== null ? `${defaultLimit}/วัน (ค่ากลาง)` : "ค่ากลาง";
    }
    return (
        <span className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${className}`}>
            {label}
        </span>
    );
}

//จำนวนหน้าที่กำหนดให้แสดง
const PAGE_SIZE_OPTIONS = [10, 20, 50];

export default function UserManagement() {
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [genderFilter, setGenderFilter] = useState<"ALL" | GenderKey>("ALL");
    const [quotaUser, setQuotaUser] = useState<User | null>(null);
    const [defaultLimit, setDefaultLimit] = useState<number | null>(null);


    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);



    const fetchUsers = async () => {
        try {
            setLoading(true);
            setError(null);
            setUsers(await getUsers());
        } catch (err) {
            console.error("Failed to fetch users:", err);
            setError("ไม่สามารถโหลดข้อมูล user ได้");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
        // ค่ากลางไว้แสดงในป้ายโควตา — โหลดไม่ได้ก็ยังใช้หน้านี้ได้
        getTryOnRateLimit()
            .then((c) => setDefaultLimit(c.daily_limit))
            .catch(() => setDefaultLimit(null));
    }, []);

    useEffect(() => {
        setPage(1);
    }, [query, genderFilter, pageSize]);

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return users.filter((u) => {
            const g = (u.gender ?? "").toLowerCase();
            const genderKey: GenderKey = g === "male" || g === "female" ? g : "other";

            const matchGender = genderFilter === "ALL" || genderKey === genderFilter;
            const matchQuery =
                !q ||
                (u.name ?? "").toLowerCase().includes(q) ||
                (u.email ?? "").toLowerCase().includes(q);
            return matchGender && matchQuery;
        });
    }, [users, query, genderFilter]);

    //totalPages จำนวนหน้าทั้งหมด
    const totalPages = Math.max(1, Math.ceil(visible.length / pageSize)); // จำนวนหน้าทั้งหมด (อย่างน้อย 1)
    //currentPage คือหน้าปัจจุบันที่ปลอดภัย
    const currentPage = Math.min(page, totalPages); // กันหน้าเกินเมื่อข้อมูลลดลง
    //startIdx คือตำแหน่งเริ่มต้นใน array
    const startIdx = (currentPage - 1) * pageSize; // index เริ่มต้นของหน้านี้
    //paged คือรายชื่อเฉพาะหน้านี้
    const paged = useMemo(
        () => visible.slice(startIdx, startIdx + pageSize), // ตัดเฉพาะแถวของหน้านี้
        [visible, startIdx, pageSize]
    );
    //from และ to คือตัวเลขสำหรับข้อความ "แสดง X–Y จาก Z ผู้ใช้
    const from = visible.length === 0 ? 0 : startIdx + 1; // ลำดับแถวแรกที่แสดง
    const to = Math.min(startIdx + pageSize, visible.length); // ลำดับแถวสุดท้ายที่แสดง


    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

    const handleAction = async (type: "suspend" | "delete", user: User) => {
        // ยืนยันก่อนทำรายการ — ปลดระงับทำที่หน้าคำร้องขอปลดระงับ (Appeals) เท่านั้น
        const displayName = user.name ?? user.email ?? "-";
        const confirmMessage =
            type === "delete"
                ? `ยืนยันการลบผู้ใช้ ${displayName} `
                : `ยืนยันการระงับผู้ใช้ ${displayName} ?`;
        if (!window.confirm(confirmMessage)) return;

        try {
            setActionLoadingId(user.id);

            if (type === "delete") {
                await deleteUser(user.id);
                setUsers((prev) => prev.filter((u) => u.id !== user.id));
                console.log(`[User] deleted: ${user.email}`);
            } else {
                await updateUserStatus(user.id, "suspended");
                setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, status: "suspended" } : u)));
                console.log(`[User] suspended: ${user.email}`);
            }
        } catch (err: any) {
            console.error(
                "[User] action failed:",
                err?.response?.data?.error ?? err?.response?.data?.message ?? err
            );
        } finally {
            setActionLoadingId(null);
        }
    };

    return (
        <div className="space-y-5">
            <header className="flex flex-col gap-3 pb-2 text-left sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-admin-600">Users</p>
                    <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-tight text-sand-900">User Management</h1>
                </div>
            </header>


            <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                    <svg
                        className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-sand-500"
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
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="ค้นหาชื่อ หรืออีเมลผู้ใช้"
                        className="w-full rounded-xl border border-line bg-white py-2.5 pl-12 pr-4 text-sm text-sand-900 placeholder:text-sand-400 focus:outline-none focus:border-admin-300 focus:ring-2 focus:ring-admin-200"
                    />
                </div>
                <select
                    value={genderFilter}
                    onChange={(e) => setGenderFilter(e.target.value as "ALL" | GenderKey)}
                    aria-label="กรองตามเพศ"
                    className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-sand-900 focus:outline-none focus:border-admin-300 focus:ring-2 focus:ring-admin-200 sm:w-44"
                >
                    <option value="ALL">เพศ: ทั้งหมด</option>
                    <option value="male">ชาย</option>
                    <option value="female">หญิง</option>
                    <option value="other">ไม่ระบุ</option>
                </select>

            </div>

            <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-4 sm:px-6 md:px-8 md:py-5">
                    <h2 className="text-base font-bold text-sand-900 sm:text-lg">รายชื่อผู้ใช้</h2>
                    <span className="text-sm text-sand-500">{formatNumber(visible.length)} คน</span>
                </div>

                {loading && (
                    <div className="border-t border-line px-4 py-10 text-center text-sand-400">
                        กำลังโหลด...
                    </div>
                )}

                {!loading && error && (
                    <div className="border-t border-line px-4 py-10 text-center text-red-600">
                        {error}{" "}
                        <Button variant="outline" size="sm" className="ml-2" onClick={fetchUsers}>
                            ลองใหม่
                        </Button>
                    </div>
                )}

                {!loading && !error && visible.length === 0 && (
                    <div className="border-t border-line px-4 py-10 text-center text-sand-400">
                        {users.length === 0 ? "ยังไม่มีผู้ใช้" : "ไม่พบผู้ใช้ที่ตรงกับเงื่อนไข"}
                    </div>
                )}

                {!loading && !error && visible.length > 0 && (
                    <>
                        {/* Mobile */}
                        <ul className="divide-y divide-line border-t border-line md:hidden">
                            {paged.map((user) => (
                                <li key={user.id} className="px-4 py-4 sm:px-6">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-sand-900">{user.name}</p>
                                            <p className="break-all text-xs text-sand-500">{user.email ?? "-"}</p>
                                        </div>
                                        <div className="flex shrink-0 flex-col items-end gap-1">
                                            <GenderBadge gender={user.gender} />
                                            <RoleBadge />
                                        </div>

                                    </div>
                                    <div className="mt-3 flex items-center gap-2">
                                        <StatusBadge status={user.status} />
                                        <QuotaBadge user={user} defaultLimit={defaultLimit} />
                                        <div className="ml-auto flex gap-2">
                                            <Button size="sm" variant="outline" onClick={() => setQuotaUser(user)}>
                                                โควตา
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="warning"
                                                disabled={actionLoadingId === user.id || user.status === "suspended"}
                                                onClick={() => handleAction("suspend", user)}
                                            >
                                                ระงับ
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="danger"
                                                disabled={actionLoadingId === user.id}
                                                onClick={() => handleAction("delete", user)}
                                            >
                                                ลบ
                                            </Button>
                                        </div>
                                    </div>

                                </li>
                            ))}
                        </ul>

                        {/* Desktop */}
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full text-left text-sm">
                                <thead className="border-y border-line bg-sand-50 text-[11px] font-semibold uppercase tracking-wider text-sand-500">
                                    <tr>
                                        <th scope="col" className="px-8 py-4 font-normal">ผู้ใช้</th>
                                        <th scope="col" className="px-4 py-4 font-normal">อีเมล</th>
                                        <th scope="col" className="px-4 py-4 font-normal">เพศ</th>
                                        <th scope="col" className="px-4 py-4 font-normal">บทบาท</th>
                                        <th scope="col" className="px-4 py-4 font-normal">สถานะ</th>
                                        <th scope="col" className="px-4 py-4 font-normal">โควตา gen รูป</th>
                                        <th scope="col" className="px-8 py-4" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {paged.map((user) => (
                                        <tr key={user.id} className="border-b border-line/70 hover:bg-sand-50/80">
                                            <td className="px-8 py-4 font-medium text-sand-900">{user.name}</td>
                                            <td className="break-all px-4 py-4 text-sand-600">{user.email ?? "-"}</td>
                                            <td className="px-4 py-4">
                                                <GenderBadge gender={user.gender} />
                                            </td>
                                            <td className="px-4 py-4">
                                                <RoleBadge />
                                            </td>
                                            <td className="px-4 py-4">
                                                <StatusBadge status={user.status} />
                                            </td>
                                            <td className="px-4 py-4">
                                                <QuotaBadge user={user} defaultLimit={defaultLimit} />
                                            </td>
                                            <td className="px-8 py-4">
                                                <div className="flex justify-end gap-2">
                                                    <Button size="sm" variant="outline" onClick={() => setQuotaUser(user)}>
                                                        โควตา
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="warning"
                                                        disabled={actionLoadingId === user.id || user.status === "suspended"}
                                                        onClick={() => handleAction("suspend", user)}
                                                    >
                                                        ระงับ
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="danger"
                                                        disabled={actionLoadingId === user.id}
                                                        onClick={() => handleAction("delete", user)}
                                                    >
                                                        ลบ
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex flex-col gap-3 border-t border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 md:px-8">
                            <p className="text-sm text-sand-500">
                                แสดง {formatNumber(from)}–{formatNumber(to)} จาก {formatNumber(visible.length)} ผู้ใช้
                            </p>

                            <div className="flex items-center gap-2">
                                <span className="text-sm text-sand-500">แถวต่อหน้า</span>
                                <select
                                    value={pageSize}
                                    onChange={(e) => setPageSize(Number(e.target.value))}
                                    aria-label="แถวต่อหน้า"
                                    className="rounded-xl border border-line bg-white px-3 py-2 text-sm text-sand-900 focus:outline-none focus:border-admin-300 focus:ring-2 focus:ring-admin-200"
                                >
                                    {PAGE_SIZE_OPTIONS.map((n) => (
                                        <option key={n} value={n}>{n}</option>
                                    ))}
                                </select>

                                <button
                                    type="button"
                                    onClick={() => setPage(currentPage - 1)}
                                    disabled={currentPage <= 1}
                                    aria-label="หน้าก่อนหน้า"
                                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-sand-600 hover:bg-sand-50/80 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M12.5 4.5L7 10l5.5 5.5" />
                                    </svg>
                                </button>

                                <span className="flex h-9 min-w-9 items-center justify-center rounded-xl bg-admin-100 px-3 text-sm font-medium text-admin-800">
                                    {formatNumber(currentPage)}
                                </span>

                                <button
                                    type="button"
                                    onClick={() => setPage(currentPage + 1)}
                                    disabled={currentPage >= totalPages}
                                    aria-label="หน้าถัดไป"
                                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-sand-600 hover:bg-sand-50/80 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M7.5 4.5L13 10l-5.5 5.5" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {quotaUser && (
                <TryOnQuotaModal
                    user={quotaUser}
                    defaultLimit={defaultLimit}
                    onClose={() => setQuotaUser(null)}
                    onSaved={(updated) => {
                        setUsers((prev) => prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)));
                        setQuotaUser(null);
                    }}
                />
            )}
        </div>
    );
}