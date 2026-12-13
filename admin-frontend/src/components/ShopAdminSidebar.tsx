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
  "bg-gradient-to-r from-admin-300 to-admin-400 text-[#2A1F1A] shadow-[0_6px_18px_rgba(194,151,74,0.25),inset_0_1px_0_rgba(255,255,255,0.4)]";
const idleItem = "text-[#CDBFAE] hover:bg-white/[0.06] hover:text-white";

function IconChip({ icon, active }: { icon: string; active: boolean }) {
  return (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[17px] transition-colors ${
        active
          ? "bg-[#3B2C25]/10 text-[#3B2C25]"
          : "bg-white/[0.04] text-[#A8988A] group-hover:bg-white/10 group-hover:text-admin-300"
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
  tone = "dark",
}: {
  name: string;
  logoUrl: string | null;
  tone?: "dark" | "light";
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={`โลโก้ร้าน${name}`}
          className="h-10 w-10 shrink-0 rounded-xl bg-white object-cover shadow-[0_4px_14px_rgba(194,151,74,0.3)] ring-2 ring-admin-300/60"
        />
      ) : (
        // ร้านที่ยังไม่มีโลโก้ → กล่องไล่สีทอง แสดงตัวอักษรแรกของชื่อร้าน
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-admin-300 via-admin-500 to-admin-700 text-lg font-bold text-[#2A1F1A] shadow-[0_4px_14px_rgba(194,151,74,0.35),inset_0_1px_0_rgba(255,255,255,0.35)]">
          {getBrandInitial(name) || <IonIcon icon={storefrontOutline} />}
        </span>
      )}
      <span className="min-w-0">
        <span
          className={`block truncate text-lg font-semibold leading-none tracking-tight ${
            tone === "dark" ? "text-[#F7F1E6]" : "text-[#3B2C25]"
          }`}
        >
          {name || "LongDress"}
        </span>
        <span
          className={`mt-1.5 block text-[10px] font-semibold uppercase tracking-[0.22em] ${
            tone === "dark" ? "text-admin-400" : "text-admin-600"
          }`}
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
    <div className="rounded-xl bg-white/[0.04] px-3 py-2.5 ring-1 ring-inset ring-white/[0.06]">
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
              className="w-full rounded-md border border-white/15 bg-white/10 px-2 py-1 text-sm text-white placeholder:text-[#9C8B7A] focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70"
            />
          ) : (
            <p className="truncate text-sm font-medium text-[#F7F1E6]" title={displayName}>
              {displayName}
            </p>
          )}
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-admin-500/20 px-1.5 py-px text-[10.5px] font-semibold text-admin-300 ring-1 ring-inset ring-admin-400/30">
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
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-admin-300 transition-colors hover:bg-white/10 disabled:opacity-50"
          >
            <IonIcon icon={checkmarkOutline} />
          </button>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            aria-label="แก้ไขชื่อ"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base text-[#A8988A] transition-colors hover:bg-white/10 hover:text-white"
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
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-[#A8988A] transition hover:bg-[#B4452F]/20 hover:text-[#F3B9A8] focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70"
        >
          <IonIcon icon={logOutOutline} />
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs text-[#F3B9A8]">{error}</p>}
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
      <div className="fixed left-0 top-0 z-40 flex h-16 w-full items-center justify-between border-b border-[#EADFC9] bg-[#FBF8F2]/90 px-5 backdrop-blur md:hidden">
        <Logo name={brandName} logoUrl={brandLogoUrl} tone="light" />

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-[#766454] transition-colors hover:bg-[#F3ECDF] focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70"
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
        className={`fixed left-0 top-0 z-50 flex h-screen w-64 flex-col overflow-hidden bg-gradient-to-b from-[#3B2C25] via-[#33261F] to-[#2A1F1A] text-[#E9DFD0] shadow-[4px_0_24px_rgba(28,20,16,0.12)] transition-transform duration-300 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
      >
        {/* แสงทองจาง ๆ มุมบน */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-admin-500/20 blur-3xl"
        />

        {/* Logo */}
        <div className="relative flex h-20 shrink-0 items-center justify-between px-5">
          <Logo name={brandName} logoUrl={brandLogoUrl} />

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-[#B8A898] transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-400/70 md:hidden"
            aria-label="Close sidebar"
          >
            <IonIcon icon={closeOutline} />
          </button>
        </div>

        <div className="mx-5 h-px bg-gradient-to-r from-transparent via-admin-400/30 to-transparent" />

        {/* Shop Admin Label */}
        <div className="relative px-6 pb-2 pt-5">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#9C8B7A]">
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
                      ? "bg-white/[0.06] text-white ring-1 ring-inset ring-white/[0.08]"
                      : idleItem
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[17px] transition-colors ${
                      inProductSection
                        ? "bg-white/10 text-admin-300"
                        : "bg-white/[0.04] text-[#A8988A] group-hover:bg-white/10 group-hover:text-admin-300"
                    }`}
                  >
                    <IonIcon icon={item.icon} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <IonIcon
                    icon={productOpen ? chevronDownOutline : chevronForwardOutline}
                    className={`text-sm transition-colors ${
                      inProductSection ? "text-admin-300" : "text-[#8C7C6D]"
                    }`}
                  />
                </button>

                {/* Group children */}
                {productOpen && (
                  <div className="relative ml-[27px] mt-1 space-y-1 border-l border-white/10 pl-2.5">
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
                                  ? "text-[#2A1F1A]"
                                  : "text-[#9C8B7A] group-hover:text-admin-300"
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
        <div className="relative shrink-0 border-t border-white/[0.07] p-3">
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
