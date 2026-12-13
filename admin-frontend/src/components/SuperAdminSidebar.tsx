import { useState, useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { IonIcon } from "@ionic/react";
import {
    alertCircleOutline,
    closeOutline,
    gridOutline,
    menuOutline,
    storefrontOutline,
    peopleOutline,
    sparklesOutline,
    bodyOutline,
    logOutOutline,
    settingsOutline,
    chatbubblesOutline,
    swapHorizontalOutline,
    notificationsOutline
} from "ionicons/icons";
import { logoutAdmin as logoutAdminApi } from "../services/adminAuthService";
import { invalidateAll } from "../services/cache";
import { logoutAdmin as clearAdminAuth } from "../store/adminSlice";
import ConfirmLogoutModal from "./ConfirmLogoutModal";
import { fetchPendingCounts } from "../store/pendingRequestsSlice";
import type { RootState, AppDispatch } from "../store/store";


// เมนูแบ่งเป็นกลุ่ม (section) — label แสดงหัวข้อกลุ่มใน nav (undefined = เมนูหลักด้านบน)
type MenuItem = { name: string; path: string; icon: typeof gridOutline };

const menuSections: Array<{ label?: string; items: MenuItem[] }> = [
    {
        // เมนูหลัก (หัวข้อ "Super Admin" วาดไว้เหนือ nav แล้ว)
        items: [
            {
                name: "Dashboard",
                path: "",
                icon: gridOutline
            },
            {
                name: "Store Management",
                path: "/store-management",
                icon: storefrontOutline
            },
            {
                name: "User Management",
                path: "/user-management",
                icon: peopleOutline
            },
            // {
            //     name: "Admin Management",
            //     path: "/admin-management",
            //     icon: shieldCheckmarkOutline
            // },
            {
                name: "AI Prompt Management",
                path: "/ai-prompt-management",
                icon: sparklesOutline
            },
            // {
            //     name: "Product Management",
            //     path: "/product-management",
            //     icon: pricetagsOutline
            // },
            {
                name: "Model Management",
                path: "/model-management",
                icon: bodyOutline
            },
            {
                name: "Alerts",
                path: "/alerts",
                icon: notificationsOutline
            },
            {
                name: "System",
                path: "/system",
                icon: settingsOutline
            }
        ]
    },
    {
        // คิวงานรอพิจารณา — label กลุ่มจะแสดง badge รวมเมื่อมีคำขอ PENDING
        label: "Requests",
        items: [
            {
                name: "Appeals",
                path: "/appeals",
                icon: chatbubblesOutline
            },
            {
                name: "AI Reports",
                path: "/ai-reports",
                icon: alertCircleOutline
            },
            {
                name: "Owner Transfer Requests",
                path: "/owner-transfer-requests",
                icon: swapHorizontalOutline
            }
        ]
    }
]


const itemBase =
    "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70";

function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
    return (
        <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-admin-300 via-admin-500 to-admin-700 text-xl text-[#2A1F1A] shadow-[0_4px_14px_rgba(194,151,74,0.35),inset_0_1px_0_rgba(255,255,255,0.35)]">
                <IonIcon icon={storefrontOutline} />
            </span>
            <span
                className={`text-left text-lg font-semibold leading-none tracking-tight ${
                    tone === "dark" ? "text-[#F7F1E6]" : "text-[#3B2C25]"
                }`}
            >
                LongDress
                <span className="mt-1.5 block text-[10px] font-semibold uppercase tracking-[0.22em] text-admin-400">
                    Super Admin
                </span>
            </span>
        </span>
    );
}

function CountBadge({ count, active = false }: { count: number; active?: boolean }) {
    return (
        <span
            className={`ml-auto inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                active
                    ? "bg-[#3B2C25] text-admin-200"
                    : "bg-admin-500/20 text-admin-300 ring-1 ring-inset ring-admin-400/30"
            }`}
        >
            {count > 99 ? "99+" : count}
        </span>
    );
}

export default function SuperAdminSidebar() {
    const [isOpen, setIsOpen] = useState(false);
    const [confirmLogout, setConfirmLogout] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    // จำนวนคำขอ PENDING แต่ละคิวจาก Redux store — หน้าตัดสินคำขอจะ dispatch fetchPendingCounts เพื่อ sync badge สด
    const pendingAppealsCount = useSelector(
        (state: RootState) => state.pendingRequests.pendingAppeals
    );
    const pendingTransferCount = useSelector(
        (state: RootState) => state.pendingRequests.pendingTransfers
    );
    const pendingReportsCount = useSelector(
        (state: RootState) => state.pendingRequests.pendingReports
    );
    const newAlertsCount = useSelector(
        (state: RootState) => state.pendingRequests.newAlerts
    );
    const dispatch = useDispatch<AppDispatch>();
    const navigate = useNavigate();

    useEffect(() => {
        dispatch(fetchPendingCounts());
        // alerts เกิดจากระบบเอง (ไม่ได้เกิดจากการกระทำในหน้านี้) จึง poll ทุก 60 วินาที
        const timer = window.setInterval(() => dispatch(fetchPendingCounts()), 60_000);
        return () => window.clearInterval(timer);
    }, [dispatch]);

    const handleLogout = async () => {
        setLoggingOut(true);

        try {
            await logoutAdminApi();
        } catch (error) {
            // ถ้า API ล้มเหลวก็ยังเคลียร์ state และเด้งกลับหน้า login
            console.error("Logout failed:", error);
        } finally {
            setLoggingOut(false);
            setConfirmLogout(false);
            // ล้าง cache ทั้งหมด — กันบัญชีอื่น login ต่อแล้วเห็นข้อมูลเดิม
            invalidateAll();
            dispatch(clearAdminAuth());
            navigate("/login", { replace: true });
        }
    };

    const basePath = `/superadmin`;

    const admin = useSelector((state: RootState) => state.admin.admin);
    const displayName = admin?.name?.trim() || "Super Admin";
    const initial = (admin?.name?.trim() || admin?.email || "S").charAt(0).toUpperCase();
    const requestsPending = pendingAppealsCount + pendingTransferCount + pendingReportsCount;
    const totalPending = requestsPending + newAlertsCount; // จุดแจ้งเตือนบนปุ่มเมนูมือถือ

    return (
        <>
            {/* Mobile Header */}
            <div className="fixed left-0 top-0 z-40 flex h-16 w-full items-center justify-between border-b border-[#EADFC9] bg-[#FBF8F2]/90 px-5 backdrop-blur md:hidden">
                <Logo tone="light" />

                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    className="relative rounded-xl p-2 text-2xl text-[#3B2C25] transition hover:bg-[#F1EADC]"
                    aria-label="Open sidebar"
                >
                    <IonIcon icon={menuOutline} />
                    {totalPending > 0 && (
                        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-admin-500 ring-2 ring-[#FBF8F2]" />
                    )}
                </button>
            </div>

            {/* Mobile Overlay */}
            {isOpen && (
                <div
                    className="fixed inset-0 z-40 bg-[#1C1410]/50 backdrop-blur-[2px] md:hidden"
                    onClick={() => setIsOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* Sidebar */}
            <aside
                className={`
                  fixed left-0 top-0 z-50 flex h-screen w-64 flex-col overflow-hidden
                  bg-gradient-to-b from-[#3B2C25] via-[#33261F] to-[#2A1F1A]
                  text-[#E9DFD0] shadow-[4px_0_24px_rgba(28,20,16,0.12)]
                  transition-transform duration-300
                  ${isOpen ? "translate-x-0" : "-translate-x-full"}
                  md:translate-x-0
                `}
            >
                {/* แสงทองจาง ๆ มุมบน */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-admin-500/20 blur-3xl"
                />

                {/* Logo */}
                <div className="relative flex h-20 items-center justify-between px-5">
                    <Logo />

                    <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className="rounded-lg p-1 text-2xl text-[#B8A898] transition hover:bg-white/10 hover:text-white md:hidden"
                        aria-label="Close sidebar"
                    >
                        <IonIcon icon={closeOutline} />
                    </button>
                </div>

                <div className="mx-5 h-px bg-gradient-to-r from-transparent via-admin-400/30 to-transparent" />

                {/* Navigation */}
                <nav
                    aria-label="Super admin"
                    className="relative flex-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin]"
                >
                    {menuSections.map((section) => (
                        <div key={section.label ?? "main"} className="space-y-1 pb-4">
                            <div className="flex items-center justify-between px-3 pb-2 pt-1">
                                <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#9C8B7A]">
                                    {section.label ?? "Overview"}
                                </p>
                                {section.label && requestsPending > 0 && (
                                    <span className="rounded-full bg-admin-500 px-2 py-0.5 text-[10.5px] font-bold text-[#2A1F1A]">
                                        {requestsPending}
                                    </span>
                                )}
                            </div>

                            {section.items.map((item) => {
                                const itemPendingCount =
                                    item.path === "/appeals"
                                        ? pendingAppealsCount
                                        : item.path === "/owner-transfer-requests"
                                          ? pendingTransferCount
                                          : item.path === "/ai-reports"
                                            ? pendingReportsCount
                                            : item.path === "/alerts"
                                              ? newAlertsCount
                                              : 0;

                                return (
                                    <NavLink
                                        key={item.name}
                                        to={`${basePath}${item.path}`}
                                        end={item.path === ""}
                                        onClick={() => setIsOpen(false)}
                                        className={({ isActive }) =>
                                            `${itemBase} ${isActive
                                                ? "bg-gradient-to-r from-admin-300 to-admin-400 text-[#2A1F1A] shadow-[0_6px_18px_rgba(194,151,74,0.25),inset_0_1px_0_rgba(255,255,255,0.4)]"
                                                : "text-[#CDBFAE] hover:bg-white/[0.06] hover:text-white"
                                            }`
                                        }
                                    >
                                        {({ isActive }) => (
                                            <>
                                                <span
                                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg transition-colors ${isActive
                                                        ? "bg-[#3B2C25]/10 text-[#3B2C25]"
                                                        : "bg-white/[0.04] text-[#A8988A] group-hover:bg-white/10 group-hover:text-admin-300"
                                                        }`}
                                                >
                                                    <IonIcon icon={item.icon} />
                                                </span>
                                                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                                                {itemPendingCount > 0 && (
                                                    <CountBadge count={itemPendingCount} active={isActive} />
                                                )}
                                            </>
                                        )}
                                    </NavLink>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {/* Footer — โปรไฟล์ + ออกจากระบบ */}
                <div className="relative border-t border-white/[0.07] p-3">
                    <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-2.5 ring-1 ring-inset ring-white/[0.06]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-admin-200 to-admin-500 text-sm font-bold text-[#3B2C25]">
                            {initial}
                        </span>
                        <div className="min-w-0 flex-1 text-left">
                            <p className="truncate text-sm font-medium text-[#F7F1E6]">{displayName}</p>
                            <p className="truncate text-[11px] text-[#9C8B7A]">{admin?.email ?? "Platform administrator"}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setIsOpen(false);
                                setConfirmLogout(true);
                            }}
                            title="Logout"
                            aria-label="Logout"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-[#A8988A] transition hover:bg-[#B4452F]/20 hover:text-[#F3B9A8] focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70"
                        >
                            <IonIcon icon={logOutOutline} />
                        </button>
                    </div>
                </div>
            </aside>

            {/* Confirm logout modal */}
            <ConfirmLogoutModal
                open={confirmLogout}
                loading={loggingOut}
                onCancel={() => setConfirmLogout(false)}
                onConfirm={handleLogout}
            />
        </>
    );

}