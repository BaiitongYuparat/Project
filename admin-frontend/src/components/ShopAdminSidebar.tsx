import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { IonIcon } from "@ionic/react";
import {
  chevronDownOutline,
  chevronForwardOutline,
  closeOutline,
  gridOutline,
  menuOutline,
  pricetagsOutline,
  resizeOutline,
  logOutOutline,
  storefrontOutline,
  personOutline,
  settingsOutline,
  pencilOutline,
  checkmarkOutline,
} from "ionicons/icons";
import { logoutAdmin as logoutAdminApi, updateAdminName } from "../services/adminAuthService";
import type { RootState } from "../store/store";
import { invalidateAll } from "../services/cache";
import { logoutAdmin as clearAdminAuth, setAdminName } from "../store/adminSlice";
import ConfirmLogoutModal from "./ConfirmLogoutModal";
import { getBrandSettings } from "../services/ShopAdmin/brandService";
import type { BrandSettings } from "../types/brand";

// ชื่อร้าน/โลโก้ที่แสดงบนหัว sidebar (ดึงจาก Store Settings ของร้าน)
function useShopBrand(slug: string | undefined) {
  const [brand, setBrand] = useState<Pick<
    BrandSettings,
    "brand_name" | "logo_url"
  > | null>(null);

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;

    getBrandSettings(slug)
      .then((data) => {
        if (!cancelled) {
          setBrand({
            brand_name: data.brand_name,
            logo_url: data.logo_url,
          });
        }
      })
      .catch((error) => {
        // โหลดไม่ได้ก็ยังแสดงหน้าได้ แค่ใช้ชื่อ default
        console.error("Failed to load shop brand:", error);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  return brand;
}

// รายการเมนู — มี children = กลุ่มแบบ dropdown (กดหัวข้อแล้วกาง/หุบ)
const menuItems = [
  {
    name: "Dashboard",
    path: "",
    icon: gridOutline,
  },
  {
    name: "Product",
    icon: pricetagsOutline,
    children: [
      {
        name: "Product Management",
        path: "/products",
        icon: pricetagsOutline,
      },
      {
        name: "Size Charts",
        path: "/size-charts",
        icon: resizeOutline,
      },
    ],
  },
  {
    name: "Admin Management",
    path: "/admin",
    icon: personOutline,
  },
  {
    name: "Store Settings",
    path: "/settings",
    icon: settingsOutline,
  },
];

const itemBase =
  "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70";

// สไตล์เมนูตอน active / ปกติ — ใช้ร่วมกันทั้งเมนูหลักและเมนูย่อย
const activeItem =
  "bg-gradient-to-r from-[#6B5443] to-[#4F3D34] text-[#FBF3E0] shadow-[0_8px_18px_-10px_rgba(59,44,37,0.6)]";
const idleItem = "text-sand-700 hover:bg-[#EADFC9]/60 hover:text-sand-900";

function IconChip({ icon, active }: { icon: string; active: boolean }) {
  return (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[17px] transition-colors ${
        active
          ? "bg-white/[0.12] text-[#F1E2BF]"
          : "bg-white/70 text-sand-700 group-hover:bg-white group-hover:text-secondary"
      }`}
    >
      <IonIcon icon={icon} />
    </span>
  );
}

// ตัวอักษรแรกของชื่อร้าน สำหรับ initial avatar กรณีไม่มีโลโก้
const getBrandInitial = (name: string) => {
  const first = Array.from(name.trim())[0];
  return first ? first.toUpperCase() : "";
};

function Logo({
  name,
  logoUrl,
}: {
  name: string;
  logoUrl: string | null;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={`โลโก้ร้าน${name}`}
          className="h-11 w-11 shrink-0 rounded-full bg-white object-cover shadow-[0_6px_16px_-6px_rgba(28,20,16,0.5)] ring-[1.5px] ring-[#CFAE6E]"
        />
      ) : (
        // ร้านที่ยังไม่มีโลโก้ → เหรียญโมโนแกรมขอบทองแบบหน้า login
        <span className="flex h-11 w-11 shrink-0 rounded-full bg-gradient-to-b from-[#F1E2BF] via-[#CFAE6E] to-[#9C7838] p-[1.5px] shadow-[0_6px_16px_-6px_rgba(28,20,16,0.5)]">
          <span className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-b from-[#4A3930] to-[#2A1F1A] text-lg font-semibold text-[#F1E2BF]">
            {getBrandInitial(name) || <IonIcon icon={storefrontOutline} />}
          </span>
        </span>
      )}
      <span className="min-w-0">
        <span
          className="block truncate text-lg font-semibold leading-normal tracking-tight text-sand-900"
        >
          {name || "LongDress"}
        </span>
        <span
          className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.26em] text-admin-700"
        >
          Shop Admin
        </span>
      </span>
    </span>
  );
}

const ROLE_LABEL: Record<string, string> = {
  OWNER: "เจ้าของร้าน",
  ADMIN: "แอดมิน",
};

// การ์ดบัญชีที่ล็อกอินอยู่: ชื่อ (แก้ได้ด้วยดินสอ) + role ในร้านนี้
function AccountCard({
  slug,
  onLogout,
}: {
  slug: string | undefined;
  onLogout: () => void;
}) {
  const dispatch = useDispatch();
  const admin = useSelector((state: RootState) => state.admin.admin);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!admin) return null;

  const memberRole = admin.brandMemberships.find((m) => m.slug === slug)?.role;
  const roleLabel = memberRole ? ROLE_LABEL[memberRole] : "Shop Admin";
  const displayName = admin.name?.trim() || admin.email;

  const startEdit = () => {
    setDraft(admin.name ?? "");
    setError("");
    setEditing(true);
  };

  const save = async () => {
    const name = draft.trim();
    if (!name) {
      setError("กรุณากรอกชื่อ");
      return;
    }
    if (name === (admin.name ?? "")) {
      setEditing(false);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const updated = await updateAdminName(name);
      dispatch(setAdminName(updated.name ?? name));
      setEditing(false);
    } catch (e) {
      console.error("Failed to update admin name:", e);
      setError("บันทึกชื่อไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl bg-gradient-to-b from-[#FFFDF8] to-[#F7F0E3] px-3 py-2.5 shadow-card ring-1 ring-inset ring-[#CFAE6E]/45">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-admin-200 to-admin-500 text-sm font-bold text-[#3B2C25]">
          {getBrandInitial(displayName)}
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              autoFocus
              value={draft}
              maxLength={60}
              disabled={saving}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
                if (e.key === "Escape") setEditing(false);
              }}
              aria-label="ชื่อบัญชี"
              className="w-full rounded-md border border-admin-200 bg-white px-2 py-1 text-sm text-sand-900 placeholder:text-sand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70"
            />
          ) : (
            <p className="truncate text-sm font-medium text-sand-900" title={displayName}>
              {displayName}
            </p>
          )}
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-admin-100 px-1.5 py-px text-[10.5px] font-semibold text-admin-800 ring-1 ring-inset ring-admin-400/30">
            <span className="h-1.5 w-1.5 rounded-full bg-admin-400" aria-hidden="true" />
            {roleLabel}
          </span>
        </div>
        {editing ? (
          <button
            type="button"
            onClick={save}
            disabled={saving}
            aria-label="บันทึกชื่อ"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-admin-700 transition-colors hover:bg-admin-100 disabled:opacity-50"
          >
            <IonIcon icon={checkmarkOutline} />
          </button>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            aria-label="แก้ไขชื่อ"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base text-sand-700 transition-colors hover:bg-admin-100 hover:text-sand-900"
          >
            <IonIcon icon={pencilOutline} />
          </button>
        )}
        {/* ปุ่มออกจากระบบ — ไอคอนในการ์ดบัญชี แบบเดียวกับฝั่ง Super Admin */}
        <button
          type="button"
          onClick={onLogout}
          title="Logout"
          aria-label="Logout"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-sand-700 transition hover:bg-[#FBEDE8] hover:text-[#B4452F] focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70"
        >
          <IonIcon icon={logOutOutline} />
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs text-[#B4452F]">{error}</p>}
    </div>
  );
}

export default function ShopAdminSidebar() {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  // ชื่อร้าน/โลโก้สำหรับหัว sidebar (fallback เป็น LongDress ถ้าโหลดไม่ได้)
  const shopBrand = useShopBrand(slug);
  const brandName = shopBrand?.brand_name ?? "";
  const brandLogoUrl = shopBrand?.logo_url ?? null;

  const basePath = `/shopadmin/${slug}`;

  // อยู่ในส่วน Product/Size Charts ไหม — ใช้กางกลุ่ม Product อัตโนมัติ
  const inProductSection =
    location.pathname.startsWith(`${basePath}/products`) ||
    location.pathname.startsWith(`${basePath}/size-charts`);

  const [productOpen, setProductOpen] = useState(inProductSection);
  const [wasInProductSection, setWasInProductSection] =
    useState(inProductSection);

  // เด้งเข้าหน้า product/size chart ตรง ๆ → กางกลุ่มให้เสมอ
  // (ปรับ state ระหว่าง render — แทน useEffect กัน cascading render)
  if (inProductSection !== wasInProductSection) {
    setWasInProductSection(inProductSection);

    if (inProductSection) {
      setProductOpen(true);
    }
  }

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
      // ล้าง cache ข้อมูลร้านทั้งหมด — กันบัญชีอื่น login ต่อแล้วเห็นข้อมูลเดิม
      invalidateAll();
      dispatch(clearAdminAuth());
      navigate("/login", { replace: true });
    }
  };

  return (
    <>
      {/* Mobile Header */}
      <div className="fixed left-0 top-0 z-40 flex h-16 w-full items-center justify-between border-b border-admin-600/30 bg-[#FFFDF8]/90 px-5 backdrop-blur md:hidden">
        <Logo name={brandName} logoUrl={brandLogoUrl} />

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-sand-700 transition-colors hover:bg-admin-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70"
          aria-label="Open sidebar"
          aria-expanded={isOpen}
        >
          <IonIcon icon={menuOutline} />
        </button>
      </div>

      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1C1410]/45 backdrop-blur-[2px] md:hidden"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-50 flex h-screen w-64 flex-col overflow-hidden bg-gradient-to-b from-[#FAF4E8] to-[#F2E8D6] text-sand-900 shadow-[4px_0_24px_rgba(59,44,37,0.06)] transition-transform duration-300 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
      >
        {/* แสงทองจาง ๆ มุมบน */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(320px_240px_at_50%_-6%,rgba(255,255,255,0.8),transparent_70%)]"
        />
        {/* เส้นทองขอบขวา */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-[#CFAE6E]/60 via-[#CFAE6E]/30 to-[#CFAE6E]/60"
        />

        {/* Logo */}
        <div className="relative flex h-20 shrink-0 items-center justify-between px-5">
          <Logo name={brandName} logoUrl={brandLogoUrl} />

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-sand-700 transition-colors hover:bg-[#EADFC9]/60 hover:text-sand-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70 md:hidden"
            aria-label="Close sidebar"
          >
            <IonIcon icon={closeOutline} />
          </button>
        </div>

        {/* เส้นทองคั่นด้วยเพชร */}
        <div className="relative mx-6 flex items-center gap-2.5" aria-hidden="true">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#CFAE6E]/70" />
          <span className="h-1.5 w-1.5 rotate-45 border border-[#CFAE6E]" />
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#CFAE6E]/70" />
        </div>

        {/* Shop Admin Label */}
        <div className="relative px-6 pb-2 pt-5">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-sand-600">
            Shop Management
          </p>
        </div>

        {/* Navigation */}
        <nav
          aria-label="Shop admin"
          className="relative flex-1 space-y-1 overflow-y-auto px-3 pb-3 [scrollbar-width:thin]"
        >
          {menuItems.map((item) =>
            item.children ? (
              <div key={item.name}>
                {/* Group header — กดเพื่อกาง/หุบ dropdown */}
                <button
                  type="button"
                  onClick={() => setProductOpen((previous) => !previous)}
                  aria-expanded={productOpen}
                  className={`${itemBase} ${
                    inProductSection
                      ? "bg-white/60 text-sand-900"
                      : idleItem
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[17px] transition-colors ${
                      inProductSection
                        ? "bg-[#EADFC9] text-secondary"
                        : "bg-white/70 text-sand-700 group-hover:bg-white group-hover:text-secondary"
                    }`}
                  >
                    <IonIcon icon={item.icon} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <IonIcon
                    icon={productOpen ? chevronDownOutline : chevronForwardOutline}
                    className={`text-sm transition-colors ${
                      inProductSection ? "text-secondary" : "text-sand-700"
                    }`}
                  />
                </button>

                {/* Group children */}
                {productOpen && (
                  <div className="relative ml-[27px] mt-1 space-y-1 border-l border-[#CFAE6E]/50 pl-2.5">
                    {item.children.map((child) => (
                      <NavLink
                        key={child.name}
                        to={`${basePath}${child.path}`}
                        onClick={() => setIsOpen(false)}
                        className={({ isActive }) =>
                          `${itemBase} py-1.5 text-[13px] ${isActive ? activeItem : idleItem}`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <IonIcon
                              icon={child.icon}
                              className={`text-base transition-colors ${
                                isActive
                                  ? "text-[#F1E2BF]"
                                  : "text-sand-700 group-hover:text-secondary"
                              }`}
                            />
                            <span className="min-w-0 flex-1 truncate">{child.name}</span>
                          </>
                        )}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                key={item.name}
                to={`${basePath}${item.path}`}
                end={item.path === ""}
                onClick={() => setIsOpen(false)}
                className={({ isActive }) =>
                  `${itemBase} ${isActive ? activeItem : idleItem}`
                }
              >
                {({ isActive }) => (
                  <>
                    <IconChip icon={item.icon} active={isActive} />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  </>
                )}
              </NavLink>
            ),
          )}
        </nav>

        {/* Footer */}
        <div className="relative shrink-0 border-t border-[#CFAE6E]/30 p-3">
          <AccountCard
            slug={slug}
            onLogout={() => {
              setIsOpen(false);
              setConfirmLogout(true);
            }}
          />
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
