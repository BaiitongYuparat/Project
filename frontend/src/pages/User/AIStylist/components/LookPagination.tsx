import { activeClass, focusRingClass, idleClass } from "./stylistTheme";

type LookPaginationProps = {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
};

/**
 * เลขหน้าที่จะแสดง — ลุคไม่จำกัดจำนวน อาจมีหลายสิบหน้า จึงย่อเป็น
 * หน้าแรก … รอบหน้าปัจจุบัน … หน้าสุดท้าย เช่น 1 … 4 5 6 … 20
 * ("gap" = จุดไข่ปลา)
 */
const visiblePages = (page: number, totalPages: number): (number | "gap")[] => {
  // ไม่เกิน 7 หน้า แสดงครบทุกเลข
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);

  // ปุ่มรวม 7 ช่องเสมอ ไม่ให้ page bar ยืดหดตอนเปลี่ยนหน้า
  const last = totalPages;
  if (page <= 4) return [1, 2, 3, 4, 5, "gap", last];
  if (page >= last - 3) return [1, "gap", last - 4, last - 3, last - 2, last - 1, last];
  return [1, "gap", page - 1, page, page + 1, "gap", last];
};

// page bar ใต้การ์ดลุค — จำนวนหน้าตามจำนวนลุคที่ได้ (หน้าละ 6 ลุค)
export default function LookPagination({ page, totalPages, onChange }: LookPaginationProps) {
  if (totalPages <= 1) return null;

  const arrowClass = `flex h-9 w-9 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${idleClass} ${focusRingClass}`;

  return (
    <nav aria-label="เลือกหน้าลุค" className="flex flex-wrap items-center justify-center gap-2 pt-2">
      <button
        type="button"
        aria-label="หน้าก่อนหน้า"
        className={arrowClass}
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        ‹
      </button>

      {visiblePages(page, totalPages).map((n, index) =>
        n === "gap" ? (
          <span key={`gap-${index}`} className="px-1 text-sm text-[#8A7F72]">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            aria-current={n === page ? "page" : undefined}
            onClick={() => onChange(n)}
            className={`h-9 min-w-9 rounded-full px-3 text-sm font-medium transition ${focusRingClass} ${
              n === page ? activeClass : idleClass
            }`}
          >
            {n}
          </button>
        ),
      )}

      <button
        type="button"
        aria-label="หน้าถัดไป"
        className={arrowClass}
        disabled={page === totalPages}
        onClick={() => onChange(page + 1)}
      >
        ›
      </button>
    </nav>
  );
}
