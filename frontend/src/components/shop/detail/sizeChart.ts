import type {
  ProductDetailSizeGroup,
  ProductDetailSizeRow,
} from "../../../services/productService";

export type MeasureKey = "chest" | "waist" | "hips" | "length";

export const MEASURES: { key: MeasureKey; label: string }[] = [
  { key: "chest", label: "รอบอก" },
  { key: "waist", label: "รอบเอว" },
  { key: "hips", label: "รอบสะโพก" },
  { key: "length", label: "ความยาว" },
];

// ค่าอาจถูกส่งมาเป็น string (Prisma Decimal) จึงแปลงเป็นตัวเลขก่อนแสดง
export const toNumber = (value: unknown) => {
  // Number(null) = 0 → ต้องกันค่าที่ไม่ได้กรอกก่อน
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

// มีตารางไซส์ให้แสดงหรือไม่ (นับทั้งแถวเดียวและตารางแยกท่อนของสินค้า set)
export const hasAnySizeData = (
  rows: ProductDetailSizeRow[],
  groups: ProductDetailSizeGroup[] = []
) =>
  hasSizeChartData(rows) ||
  groups.some((group) => hasSizeChartData(group.rows));

// เช็คว่ามีข้อมูลตารางไซส์ให้แสดงหรือไม่ — หน้า ProductDetail ใช้ตัดสินวาง span ของการ์ดตอนจัด layout
export const hasSizeChartData = (rows: ProductDetailSizeRow[]) => {
  return (
    rows.length > 0 &&
    MEASURES.some((measure) =>
      rows.some((row) => toNumber(row[measure.key]) !== null)
    )
  );
};
