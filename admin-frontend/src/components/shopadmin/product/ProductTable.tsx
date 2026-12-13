
import { useEffect, useRef } from "react";

import type { ProductSummary } from "../../../types/product";

import Button from "../../Button";

interface ProductTableProps {
  products: ProductSummary[];
  selectedProductId: string | null;
  onSelect: (product: ProductSummary) => void;
  onEdit: (product: ProductSummary) => void;
  onDelete: (productId: string) => void;
  /** id ของสินค้าที่กำลังลบอยู่ — ปุ่มลบของแถวนั้นจะ disable กันกดซ้ำ */
  deletingId?: string | null;
  /** id ของสินค้าที่ถูกเลือกด้วย checkbox (สำหรับลบหลายรายการ) */
  selectedIds: Set<string>;
  onToggleSelect: (productId: string, checked: boolean) => void;
  /** เลือก/ยกเลิกทั้งหมด — มีผลกับรายการที่แสดงอยู่ (หลังกรอง) เท่านั้น */
  onToggleSelectAll: (checked: boolean) => void;
  onBulkDelete: () => void;
  onClearSelection: () => void;
  /** true = ปิด checkbox ชั่วคราวระหว่างลบ */
  selectionDisabled?: boolean;
}

type QualityStatus = "PENDING" | "PASSED" | "FAILED";

// รูปหลักของตาราง: เอาด้านหน้าก่อน — สินค้าแบบชุดให้ใช้รูปเต็มชุด (SET)
const getPrimaryImage = (product: ProductSummary) => {
  const images = product.images;

  return (
    images.find(
      (image) =>
        image.view === "FRONT" &&
        (image.piece === "SET" || image.piece === null),
    ) ??
    images.find((image) => image.view === "FRONT") ??
    images[0]
  );
};

const getProductQualityStatus = (
  product: ProductSummary,
): QualityStatus => {
  const images = product.images;

  if (images.length === 0) return "PENDING";

  if (images.some((image) => image.quality_status === "FAILED")) {
    return "FAILED";
  }

  if (images.every((image) => image.quality_status === "PASSED")) {
    return "PASSED";
  }

  return "PENDING";
};

function QualityStatusBadge({ status }: { status: QualityStatus }) {
  const styles = {
    PASSED: "bg-green-100 text-green-700",
    PENDING: "bg-amber-100 text-amber-700",
    FAILED: "bg-red-100 text-red-700",
  };

  const labels = {
    PASSED: "ผ่าน",
    PENDING: "รอตรวจรูป",
    FAILED: "ไม่ผ่าน",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export default function ProductTable({
  products,
  selectedProductId,
  onSelect,
  onEdit,
  onDelete,
  deletingId = null,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onBulkDelete,
  onClearSelection,
  selectionDisabled = false,
}: ProductTableProps) {
  const selectAllRef = useRef<HTMLInputElement>(null);

  const allSelected =
    products.length > 0 && products.every((product) => selectedIds.has(product.id));
  const someSelected = products.some((product) => selectedIds.has(product.id));
  const selectedCount = selectedIds.size;

  // indeterminate เป็น property ของ DOM ไม่ใช่ prop ของ React — ต้อง set ผ่าน ref
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected && !allSelected;
    }
  }, [someSelected, allSelected]);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      {/* Table Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7D8] bg-gradient-to-r from-white to-[#FBF8F2] px-5 py-4">
        <div className="flex items-center gap-3">
          <h2 className="font-semibold text-[#332F29]">
            รายการสินค้า
          </h2>

          <span className="rounded-full bg-[#FBF9F2] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#8D6428] ring-1 ring-inset ring-[#EADFBF]">
            {products.length} รายการ
          </span>
        </div>

        {selectedCount > 0 ? (
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-[#FBF9F2] px-2.5 py-1 text-xs font-semibold text-[#8D6428]">
              เลือกแล้ว {selectedCount} รายการ
            </span>

            <Button
              variant="ghost"
              size="sm"
              onClick={onClearSelection}
              disabled={selectionDisabled}
            >
              ยกเลิกการเลือก
            </Button>

            <Button
              variant="danger"
              size="sm"
              onClick={onBulkDelete}
              disabled={selectionDisabled}
            >
              ลบที่เลือก
            </Button>
          </div>
        ) : (
          <span className="hidden text-xs text-[#8B806E] sm:block">
            เลือกสินค้าเพื่อตรวจสอบรูป
          </span>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-[#EFE7D8] bg-[#FBF8F2] text-[12px] font-semibold tracking-wide text-[#8B7B6A]">
            <tr>
              <th className="w-12 px-5 py-4 font-medium">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allSelected}
                  disabled={selectionDisabled || products.length === 0}
                  onChange={(event) => onToggleSelectAll(event.target.checked)}
                  aria-label="เลือกสินค้าทั้งหมด"
                  className="h-4 w-4 cursor-pointer rounded accent-[#C2974A] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </th>
              <th className="w-40 px-5 py-4 font-medium">รูป</th>
              <th className="px-5 py-4 font-medium">สินค้า / SKU</th>
              <th className="px-5 py-4 font-medium">Category</th>
              <th className="px-5 py-4 font-medium">ราคา (฿)</th>
              <th className="px-5 py-4 font-medium">คุณภาพรูป</th>
              <th className="px-5 py-4 text-center font-medium">สถานะ</th>
              <th className="px-5 py-4 text-right font-medium">จัดการ</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F0E8DA]">
            {products.map((product) => {
              const qualityStatus = getProductQualityStatus(product);
              const isSelected = selectedProductId === product.id;
              const isChecked = selectedIds.has(product.id);
              const firstImage = getPrimaryImage(product);

              return (
                <tr
                  key={product.id}
                  onClick={() => onSelect(product)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[#FBF9F2] shadow-[inset_3px_0_0_#C2974A]"
                      : isChecked
                        ? "bg-[#FAF6EC]"
                        : "hover:bg-[#FCFAF6]"
                  }`}
                >
                  {/* Checkbox */}
                  <td
                    className="px-5 py-4"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={selectionDisabled}
                      onChange={(event) =>
                        onToggleSelect(product.id, event.target.checked)
                      }
                      aria-label={`เลือก ${product.name}`}
                      className="h-4 w-4 cursor-pointer rounded accent-[#C2974A] disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </td>

                  {/* Image */}
                  <td className="px-5 py-4">
                    {firstImage?.image_url ? (
                      <img
                        src={firstImage.image_url}
                        alt={product.name}
                        className="h-40 w-32 max-w-none rounded-xl object-cover object-top shadow-[0_4px_14px_-6px_rgba(59,44,37,0.25)] ring-1 ring-[#EFE7D8]"
                      />
                    ) : (
                      <div className="flex h-40 w-32 items-center justify-center rounded-xl border border-dashed border-[#DCCFB8] bg-[#FBF8F2] text-[#A99978]">
                        <span className="text-xs">No image</span>
                      </div>
                    )}
                  </td>

                  {/* Product Name */}
                  <td className="px-5 py-4">
                    <div className="font-medium text-[#332F29]">
                      {product.name}
                    </div>

                    <div className="mt-1 text-xs text-[#8B806E]">
                      {product.sku || "ไม่มี SKU"}
                    </div>
                  </td>

                  {/* Category */}
                  <td className="px-5 py-4">
                    <span className="rounded-md bg-[#F5EFE4] px-2 py-1 text-xs font-medium text-[#786E5D]">
                      {product.category}
                    </span>
                  </td>

                  {/* Price */}
                  <td className="px-5 py-4 font-medium tabular-nums text-[#332F29]">
                    {product.price !== null
                      ? Number(product.price).toLocaleString("th-TH")
                      : "-"}
                  </td>

                  {/* Image Quality */}
                  <td className="px-5 py-4">
                    <QualityStatusBadge status={qualityStatus} />
                  </td>

                  {/* Active Status */}
                  <td className="px-5 py-4 text-center">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                        product.is_active
                          ? "bg-[#FBF9F2] text-[#8D6428] ring-[#EADFBF]"
                          : "bg-[#F5F2EE] text-[#928474] ring-[#E3DCD2]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          product.is_active ? "bg-[#C2974A]" : "bg-[#B3A897]"
                        }`}
                      />
                      {product.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  {/* Actions */}
                  <td className="px-5 py-4">
                    <div
                      className="flex justify-end gap-3"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Button
                        variant="cream-outline"
                        size="sm"
                        onClick={() => onEdit(product)}
                      >
                        แก้ไข
                      </Button>

                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => onDelete(product.id)}
                        disabled={deletingId === product.id}
                      >
                        {deletingId === product.id ? "กำลังลบ..." : "ลบ"}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {products.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="px-5 py-16 text-center text-[#A39988]"
                >
                  <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FBF9F2] to-[#F5EFDF] text-[#AB7D33] ring-1 ring-inset ring-[#EADFBF]">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20.5 7.5 12 3.5 3.5 7.5m17 0L12 11.5m8.5-4v9L12 20.5m0-9L3.5 7.5m8.5 4v9m-8.5-13v9l8.5 4" />
                    </svg>
                  </span>
                  <p className="font-medium text-[#5F5144]">ไม่พบสินค้า</p>
                  <p className="mt-1 text-xs">ลองเปลี่ยนคำค้นหาหรือตัวกรอง</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
