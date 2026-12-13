import type {
  ProductDetailSizeGroup,
  ProductDetailSizeRow,
} from "../../../services/productService";

import SectionTitle from "./SectionTitle";
import { MEASURES, hasSizeChartData, toNumber } from "./sizeChart";

interface SizeTableProps {
  rows: ProductDetailSizeRow[];
  /** ตารางแยกท่อน (สินค้า set) — มีค่าแล้วจะแสดงแยกท่อนบน/ท่อนล่างแทน rows */
  groups?: ProductDetailSizeGroup[];
  /** หัวข้อของ section — ตั้งค่าเริ่มต้น "ตารางไซส์", ส่ง null ถ้าหน้าที่เรียกวาดหัวข้อเอง */
  title?: string | null;
}

// ตารางของแถวชุดเดียว — คอลัมน์ที่ไม่มีข้อมูลเลยจะซ่อนไป
function RowsTable({ rows }: { rows: ProductDetailSizeRow[] }) {
  const visibleMeasures = MEASURES.filter((measure) =>
    rows.some((row) => toNumber(row[measure.key]) !== null),
  );

  return (
    <div className="pd-lift overflow-x-auto rounded-[28px] bg-white ring-1 ring-secondary/[0.07] pd-card">
      <table className="w-full min-w-[320px] text-sm">
        <thead>
          <tr className="border-b border-[#C9A66B]/20 bg-[#FBF7EF] text-left text-xs uppercase tracking-wider text-[#A8854A]">
            <th className="px-5 py-3.5 font-medium">ไซส์</th>
            {visibleMeasures.map((measure) => (
              <th key={measure.key} className="px-5 py-3.5 font-medium">
                {measure.label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-[#F0E4D8] text-left text-[#49352D]">
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-5 py-3.5 font-semibold">{row.size}</td>
              {visibleMeasures.map((measure) => {
                const value = toNumber(row[measure.key]);

                return (
                  <td key={measure.key} className="px-5 py-3.5">
                    {value !== null ? value.toLocaleString("th-TH") : "—"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SizeTable({
  rows,
  groups = [],
  title = "ตารางไซส์",
}: SizeTableProps) {
  const visibleGroups = groups.filter((group) => hasSizeChartData(group.rows));

  if (visibleGroups.length === 0 && !hasSizeChartData(rows)) {
    return null;
  }

  return (
    <section>
      {title && <SectionTitle>{title}</SectionTitle>}

      {visibleGroups.length > 0 ? (
        <div className="space-y-5">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-2 text-sm font-semibold text-[#49352D]">
                {group.label}
              </p>

              <RowsTable rows={group.rows} />
            </div>
          ))}
        </div>
      ) : (
        <RowsTable rows={rows} />
      )}
    </section>
  );
}
