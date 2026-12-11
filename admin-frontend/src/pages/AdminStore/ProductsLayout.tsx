import { Outlet, useLocation, useNavigate, useParams } from "react-router-dom";

import { getProducts } from "../../services/ShopAdmin/productService";
import { hasPendingDraft } from "../../pages/AdminStore/useProductForm";

// Tab bar ระดับหน้า Products: สลับ "ดูข้อมูล (list)" ↔ "เพิ่ม/แก้สินค้า (wizard)"
// ผูกกับ route — /products = ดูข้อมูล, /products/new และ /products/:id/edit = ฟอร์ม
export default function ProductsLayout() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const basePath = `/shopadmin/${slug}/products`;

  const onForm =
    location.pathname.startsWith(`${basePath}/new`) ||
    Boolean(
      location.pathname.match(new RegExp(`^${basePath}/[^/]+/edit$`)),
    );

  const editing =
    Boolean(
      location.pathname.match(new RegExp(`^${basePath}/[^/]+/edit$`)),
    );

  // มี draft ค้างอยู่ไหม (ฟอร์มกรอกค้างที่ยังไม่บันทึก)
  const hasDraft = slug ? hasPendingDraft(slug) : false;

  // prefetch รายการสินค้าตอนชี้/โฟกัสปุ่ม tab "ดูข้อมูล" — ใช้ cache/in-flight dedupe
  // ตัวเดียวกับหน้า list จึงไม่ยิง API ซ้ำ
  const prefetchProducts = () => {
    if (!slug || !onForm) return;

    getProducts(slug).catch(() => {});
  };

  return (
    <div className="p-4 sm:p-6 lg:p-10">
      {/* Tab bar */}
      <div className="mb-6 flex w-full max-w-md overflow-x-auto rounded-full border border-line bg-white/80 p-1 shadow-card backdrop-blur sm:mb-8">
        <button
          type="button"
          aria-pressed={!onForm}
          onClick={() => navigate(basePath)}
          onPointerEnter={prefetchProducts}
          onFocus={prefetchProducts}
          onTouchStart={prefetchProducts}
          className={`flex-1 whitespace-nowrap rounded-full px-4 py-2 text-sm transition-all duration-200 ${
            !onForm
              ? "bg-gradient-to-r from-[#C2974A] to-[#AB7D33] font-medium text-white shadow-[0_4px_12px_-4px_rgba(171,125,51,0.5)]"
              : "text-[#786E5D] hover:text-[#332F29]"
          }`}
        >
          ดูข้อมูล
        </button>

        <button
          type="button"
          aria-pressed={onForm}
          onClick={() => navigate(`${basePath}/new`)}
          className={`flex-1 whitespace-nowrap rounded-full px-4 py-2 text-sm transition-all duration-200 ${
            onForm
              ? "bg-gradient-to-r from-[#C2974A] to-[#AB7D33] font-medium text-white shadow-[0_4px_12px_-4px_rgba(171,125,51,0.5)]"
              : "text-[#786E5D] hover:text-[#332F29]"
          }`}
        >
          {editing ? "แก้ไขสินค้า" : "เพิ่มสินค้า"}

          {hasDraft && (
            <span
              className="ml-2 inline-block h-2 w-2 rounded-full bg-amber-400"
              title="มีข้อมูลฟอร์มค้างไว้"
            />
          )}
        </button>
      </div>

      <Outlet />
    </div>
  );
}
