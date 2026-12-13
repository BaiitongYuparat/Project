import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IonIcon } from "@ionic/react";
import { chevronDownOutline, searchOutline, trashOutline } from "ionicons/icons";

import ConfirmModal from "../../components/ConfirmModal";
import ProductTable from "../../components/shopadmin/product/ProductTable";
import ProductQualityPanel from "../../components/shopadmin/product/ProductQuantityPanel";

import { deleteProduct, deleteProducts, getProducts, productsKey } from "../../services/ShopAdmin/productService";
import { useCachedQuery } from "../../hooks/useCachedQuery";
import type { ProductSummary } from "../../types/product";

type QualityStatus = "PENDING" | "PASSED" | "FAILED";
type StatusFilter = "ALL" | QualityStatus;

const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "PENDING", label: "รอตรวจรูป" },
  { value: "PASSED", label: "ผ่าน" },
  { value: "FAILED", label: "ไม่ผ่าน" },
];

// สถานะรวมของสินค้า: มีรูปไม่ผ่าน = ไม่ผ่าน, ผ่านครบทุกรูป = ผ่าน, นอกนั้น = รอตรวจ
const getProductStatus = (product: ProductSummary): QualityStatus => {
  const statuses = product.images.map((image) => image.quality_status);

  if (statuses.length === 0) return "PENDING";
  if (statuses.includes("FAILED")) return "FAILED";
  if (statuses.every((status) => status === "PASSED")) return "PASSED";
  return "PENDING";
};

export default function ProductManagement() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  // รายการสินค้า — มี cache จะแสดงทันทีแล้ว refetch เบื้องหลัง (กด Refresh ใช้ refresh ปกติ)
  const {
    data,
    loading,
    error: loadError,
    refresh,
  } = useCachedQuery<ProductSummary[]>(
    slug ? productsKey(slug) : null,
    (opts) =>
      slug ? getProducts(slug, opts) : Promise.reject(new Error("Missing brand slug")),
  );

  const products = data ?? [];

  // รหัสสินค้าที่เลือก
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  // error จาก action (ลบสินค้า) — แยกจาก error ของการโหลด
  const [actionError, setActionError] = useState("");

  // ลบสินค้า: state ของ modal ยืนยัน
  const [productToDelete, setProductToDelete] = useState<ProductSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  // เลือกหลายรายการด้วย checkbox เพื่อลบทีเดียว
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // ตัด id ที่ไม่มีอยู่ในรายการล่าสุดออก (เช่น สินค้าถูกลบจากที่อื่นแล้ว)
  const effectiveSelectedIds = useMemo(() => {
    const validIds = new Set(products.map((product) => product.id));

    if (Array.from(selectedIds).every((id) => validIds.has(id))) {
      return selectedIds;
    }

    return new Set(
      Array.from(selectedIds).filter((id) => validIds.has(id)),
    );
  }, [products, selectedIds]);

  // รายการ category dropdown
  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products],
  );

  // กรองสินค้า: ชื่อ/SKU + หมวดหมู่ + สถานะคุณภาพรูป
  const filteredProducts = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    return products.filter((product) => {
      const matchSearch =
        !keyword ||
        product.name.toLowerCase().includes(keyword) ||
        (product.sku ?? "").toLowerCase().includes(keyword);

      const matchCategory = !category || product.category === category;

      const matchStatus =
        statusFilter === "ALL" || getProductStatus(product) === statusFilter;

      return matchSearch && matchCategory && matchStatus;
    });
  }, [products, search, category, statusFilter]);

  const handleToggleSelect = useCallback(
    (productId: string, checked: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);

        if (checked) {
          next.add(productId);
        } else {
          next.delete(productId);
        }

        return next;
      });
    },
    [],
  );

  // เลือกทั้งหมดมีผลกับรายการที่แสดงอยู่ (หลังกรอง) เท่านั้น
  const handleToggleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);

        filteredProducts.forEach((product) => {
          if (checked) {
            next.add(product.id);
          } else {
            next.delete(product.id);
          }
        });

        return next;
      });
    },
    [filteredProducts],
  );

  // สินค้าที่เลือก: หาจาก id ในรายการที่แสดงอยู่ จึงอัปเดตตามข้อมูลล่าสุดเสมอ
  const selectedProduct =
    filteredProducts.find((product) => product.id === selectedId) ??
    filteredProducts[0] ??
    null;

  // ขณะมีสินค้าใดในรายการที่ยังมีรูป "รอตรวจ" ให้ดึงสถานะใหม่เป็นระยะจนกว่าจะตรวจเสร็จ
  // ต้อง force เพราะ cache ของรายการยัง "สด" (30 วิ) ถ้าไม่ force จะได้ข้อมูลเก่าที่ยังขึ้นรอตรวจอยู่
  const hasPendingImages = products.some((product) =>
    product.images.some((image) => image.quality_status === "PENDING"),
  );

  const refreshList = useCallback(() => refresh(), [refresh]);

  useEffect(() => {
    if (!hasPendingImages) return;

    const timer = window.setTimeout(() => {
      refresh({ force: true }).catch(() => {});
    }, 4000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [hasPendingImages, data, refresh]);

  // แก้ไขสินค้า → เปิด wizard (tab "เพิ่ม/แก้สินค้า")
  // ถ้ามีรูปไม่ผ่านการตรวจสอบ ให้เปิดตรงขั้น "รูปสินค้า & สี" เพื่ออัปใหม่ทันที
  const handleEdit = (product: ProductSummary) => {
    const hasFailedImage = product.images.some(
      (image) => image.quality_status === "FAILED",
    );

    navigate(
      `/shopadmin/${slug}/products/${product.id}/edit${
        hasFailedImage ? "?step=images" : ""
      }`,
    );
  };

  // ลบสินค้า: ขอยืนยันผ่าน ConfirmModal แทน window.confirm
  const handleDelete = (productId: string) => {
    const product = products.find((item) => item.id === productId) ?? null;

    setProductToDelete(product);
  };

  const handleConfirmDelete = async () => {
    if (!slug || !productToDelete) return;

    try {
      setDeleting(true);
      setActionError("");

      const deletedId = productToDelete.id;

      await deleteProduct(slug, deletedId);

      setSelectedIds((prev) => {
        if (!prev.has(deletedId)) return prev;

        const next = new Set(prev);
        next.delete(deletedId);

        return next;
      });

      setProductToDelete(null);
      await refresh();
    } catch (err) {
      console.error("Delete product error:", err);
      setActionError("ไม่สามารถลบสินค้าได้");
      setProductToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  // ลบหลายรายการ: เปิด ConfirmModal → ยิง bulk endpoint ครั้งเดียว
  const handleConfirmBulkDelete = async () => {
    if (!slug || effectiveSelectedIds.size === 0) return;

    const ids = Array.from(effectiveSelectedIds);

    try {
      setBulkDeleting(true);
      setActionError("");

      const { deletedCount } = await deleteProducts(slug, ids);

      setBulkConfirmOpen(false);
      setSelectedIds(new Set());

      // ลบไม่ครบทุกรายการ (เช่น มีบางรายการถูกลบไปแล้ว) — แจ้งให้ผู้ใช้รู้
      if (deletedCount < ids.length) {
        setActionError(
          `ลบสินค้าไม่สำเร็จ ${ids.length - deletedCount} รายการ`,
        );
      }

      await refresh();
    } catch (err) {
      console.error("Bulk delete products error:", err);
      setActionError("ไม่สามารถลบสินค้าได้");
      setBulkConfirmOpen(false);
    } finally {
      setBulkDeleting(false);
    }
  };

  const displayError =
    actionError || (loadError ? "ไม่สามารถโหลดรายการสินค้าได้" : "");

  // สินค้าที่เลือกอยู่ (ใช้แสดงชื่อใน modal ยืนยันลบ)
  const selectedProducts = products.filter((product) =>
    effectiveSelectedIds.has(product.id),
  );

  return (
    <div>
      {/* Header */}
      <div className="mb-6 sm:mb-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#AB7D33]">
          Catalog
        </p>
        <h1 className="mt-1 text-left text-[28px] font-bold leading-tight tracking-tight text-[#332F29]">
          Product Management
        </h1>

        <p className="mt-2 text-base text-[#8B806E]">
          จัดการข้อมูลสินค้าและตรวจสอบคุณภาพรูปสำหรับ Virtual Try-On
        </p>
      </div>

      {/* Toolbar: Search + Category + Quality filter */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:mb-6 lg:flex lg:flex-wrap lg:items-center">
        <label className="flex w-full items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm shadow-card transition focus-within:border-[#CFAE6E] focus-within:ring-4 focus-within:ring-[#C2974A]/10 lg:max-w-xs">
          <IonIcon icon={searchOutline} className="text-lg text-[#8B806E]" />
          <input
            type="text"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelectedIds(new Set());
            }}
            placeholder="ค้นหาชื่อสินค้า / SKU"
            className="w-full bg-transparent outline-none placeholder:text-[#8B806E]"
          />
        </label>

        <div className="relative w-full rounded-xl border border-line bg-white shadow-card transition focus-within:border-[#CFAE6E] focus-within:ring-4 focus-within:ring-[#C2974A]/10 lg:w-48">
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setSelectedIds(new Set());
            }}
            aria-label="กรองตามหมวดหมู่"
            className="w-full appearance-none bg-transparent py-3 pl-4 pr-10 text-sm outline-none"
          >
            <option value="">ทุกหมวดหมู่</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <IonIcon
            icon={chevronDownOutline}
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#8B806E]"
          />
        </div>

        {/* Quality filter */}
        <div className="flex w-full overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-card sm:col-span-2 lg:ml-auto lg:w-auto">
          {statusFilters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={statusFilter === filter.value}
              onClick={() => {
                setStatusFilter(filter.value);
                setSelectedIds(new Set());
              }}
              className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm transition-colors lg:flex-none ${
                statusFilter === filter.value
                  ? "bg-gradient-to-r from-[#C2974A] to-[#AB7D33] font-medium text-white shadow-[0_4px_12px_-4px_rgba(171,125,51,0.5)]"
                  : "text-[#786E5D] hover:text-[#332F29]"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error */}
      {displayError && (
        <div className="mb-5 rounded-xl border border-[#F3D5CB] bg-[#FDF3EF] px-4 py-3 text-sm text-[#B4452F] shadow-card">
          {displayError}
        </div>
      )}

      {/* Content */}
      {loading && products.length === 0 ? (
        <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-line bg-white shadow-card text-sm text-[#8B806E]">
          กำลังโหลดสินค้า...
        </div>
      ) : (
        <div
          className={`grid items-start gap-6 ${
            selectedProduct ? "lg:grid-cols-[minmax(0,1fr)_360px]" : ""
          }`}
        >
          {/* Product Table */}
          <div className="min-w-0">
            <ProductTable
              products={filteredProducts}
              selectedProductId={selectedProduct?.id ?? null}
              onSelect={(product) => setSelectedId(product.id)}
              onEdit={handleEdit}
              onDelete={handleDelete}
              deletingId={deleting ? (productToDelete?.id ?? null) : null}
              selectedIds={effectiveSelectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onBulkDelete={() => setBulkConfirmOpen(true)}
              onClearSelection={() => setSelectedIds(new Set())}
              selectionDisabled={deleting || bulkDeleting}
            />
          </div>

          {/* Product Quality Panel (ซ่อนเมื่อไม่มีสินค้าที่เลือก) */}
          {selectedProduct && (
            <div className="min-w-0 lg:sticky lg:top-6">
              <ProductQualityPanel
                key={selectedProduct.id}
                product={selectedProduct}
                onRefresh={() => {
                  refreshList().catch(() => {});
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Confirm delete modal */}
      <ConfirmModal
        open={productToDelete !== null}
        title="ลบสินค้า"
        icon={trashOutline}
        iconTone="danger"
        confirmLabel="ลบสินค้า"
        cancelLabel="ยกเลิก"
        loadingLabel="กำลังลบ..."
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setProductToDelete(null)}
        message={
          productToDelete ? (
            <>
              คุณแน่ใจหรือไม่ว่าต้องการลบ{" "}
              <span className="font-medium text-[#332F29]">
                {productToDelete.name}
              </span>
              {productToDelete.sku && (
                <span className="text-[#A39988]"> (SKU: {productToDelete.sku})</span>
              )}{" "}
              ออกจากร้าน? การลบไม่สามารถย้อนกลับได้
            </>
          ) : null
        }
      />

      {/* Confirm bulk delete modal */}
      <ConfirmModal
        open={bulkConfirmOpen}
        title={`ลบสินค้า ${selectedProducts.length} รายการ`}
        icon={trashOutline}
        iconTone="danger"
        confirmLabel="ลบสินค้าที่เลือก"
        cancelLabel="ยกเลิก"
        loadingLabel="กำลังลบ..."
        loading={bulkDeleting}
        onConfirm={handleConfirmBulkDelete}
        onCancel={() => setBulkConfirmOpen(false)}
        message={
          <>
            คุณแน่ใจหรือไม่ว่าต้องการลบ{" "}
            <span className="font-medium text-[#332F29]">
              {selectedProducts.length} รายการ
            </span>
            {selectedProducts.length > 0 && (
              <>
                {" "}
                ({selectedProducts.slice(0, 3).map((product) => product.name).join(", ")}
                {selectedProducts.length > 3
                  ? ` และอีก ${selectedProducts.length - 3} รายการ`
                  : ""}
                )
              </>
            )}{" "}
            ออกจากร้าน? การลบไม่สามารถย้อนกลับได้
          </>
        }
      />
    </div>
  );
}
