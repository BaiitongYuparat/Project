import api from "../api";
import {
  cachedQuery,
  invalidate,
} from "../cache";
import type {
  BrandSizeChart,
  ProductGender,
  SizeChartEntryForm,
  SizeChartForm,
  SizeChartRowForm,
} from "../../types/product";

// รายการตารางไซส์ — stale-while-revalidate 30 วิ
const CHARTS_TTL_MS = 30_000;

// หน้า list ต้องส่ง key นี้ให้ useCachedQuery — ไม่งั้น hook อ่าน cache ไม่เจอและค้างข้อมูลเก่า
export const chartsKey = (slug: string) => `charts:${slug}`;

// ---------- ตารางไซส์กลางของร้าน ----------

// ดึงตารางไซส์ทั้งหมดของร้าน (cache 30 วิ — stale-while-revalidate)
export const getBrandSizeCharts = (
  slug: string,
  opts: { force?: boolean } = {},
): Promise<BrandSizeChart[]> =>
  cachedQuery(
    chartsKey(slug),
    async () => {
      const response = await api.get(`/brands/${slug}/size-charts`);

      return response.data.charts as BrandSizeChart[];
    },
    CHARTS_TTL_MS,
    opts,
  );

// หลัง mutation ตารางไซส์ (หรือ product_count เปลี่ยน) — mark stale ให้หน้า list โหลดใหม่
export const invalidateCharts = (slug: string) =>
  invalidate(chartsKey(slug), { keepStale: true });

// ดึงตารางไซส์ 1 รายการ (ไม่ cache — ฟอร์มแก้ไขต้องได้ข้อมูลสด)
export const getBrandSizeChartById = async (
  slug: string,
  chartId: string
): Promise<BrandSizeChart> => {
  const response = await api.get(`/brands/${slug}/size-charts/${chartId}`);

  return response.data.chart;
};

const toPayload = (form: SizeChartForm) => ({
  name: form.name,
  gender: form.gender,
  is_freesize: form.is_freesize === true,
  entries: form.entries.map((entry) => ({
    category: entry.category,
    rows: entry.rows.map((row) => ({
      size: row.size,
      chest: row.chest === "" ? null : row.chest,
      waist: row.waist === "" ? null : row.waist,
      hips: row.hips === "" ? null : row.hips,
      length: row.length === "" ? null : row.length,
    })),
  })),
});

// สร้างตารางไซส์
export const createBrandSizeChart = async (
  slug: string,
  form: SizeChartForm
) => {
  const response = await api.post(`/brands/${slug}/size-charts`, toPayload(form));

  invalidateCharts(slug);

  return response;
};

// แก้ไขตารางไซส์
export const updateBrandSizeChart = async (
  slug: string,
  chartId: string,
  form: SizeChartForm
) => {
  const response = await api.put(
    `/brands/${slug}/size-charts/${chartId}`,
    toPayload(form),
  );

  invalidateCharts(slug);

  return response;
};

// ลบตารางไซส์ (block ถ้ามีสินค้าใช้อ้างอิง)
export const deleteBrandSizeChart = async (
  slug: string,
  chartId: string
) => {
  const response = await api.delete(`/brands/${slug}/size-charts/${chartId}`);

  invalidateCharts(slug);

  return response;
};

// helper: แปลง rows ของ entry เป็น rows สำหรับฟอร์ม
export const entryRowsToFormRows = (
  rows: BrandSizeChart["entries"][number]["rows"]
) =>
  rows.map((row) => ({
    size: row.size,
    chest: row.chest === null ? "" : String(row.chest),
    waist: row.waist === null ? "" : String(row.waist),
    hips: row.hips === null ? "" : String(row.hips),
    length: row.length === null ? "" : String(row.length),
  }));

// แถวนี้มีข้อมูลที่ผู้ใช้กรอกไว้หรือไม่ (ชื่อ FREESIZE ที่ระบบใส่ให้ไม่นับ)
const rowHasData = (row: SizeChartRowForm) =>
  (row.size.trim() !== "" && row.size.trim() !== "FREESIZE") ||
  Boolean(row.chest || row.waist || row.hips || row.length);

// หมวดนี้มีข้อมูลที่กรอกไว้หรือไม่ — ใช้ถามยืนยันก่อนลบหมวด
export const entryHasData = (entry: SizeChartEntryForm) =>
  entry.rows.some(rowHasData);

// เปิด Free Size จะเหลือแถวเดียวต่อหมวด — มีแถวที่ 2 ขึ้นไปที่กรอกไว้จะถูกทิ้งหรือไม่
export const freesizeWouldDropRows = (entries: SizeChartEntryForm[]) =>
  entries.some((entry) => entry.rows.slice(1).some(rowHasData));

// ปิด Free Size → คืนชื่อไซส์ที่ระบบใส่ให้ (FREESIZE) เป็นว่าง ให้ผู้ใช้ตั้งชื่อเอง
export const clearFreesizeNames = (
  entries: SizeChartEntryForm[],
): SizeChartEntryForm[] =>
  entries.map((entry) => ({
    ...entry,
    rows: entry.rows.map((row) =>
      row.size === "FREESIZE" ? { ...row, size: "" } : row,
    ),
  }));

// ---------- หมวด set ----------
// set เก็บเป็น 2 entry คือ set_top (ท่อนบน) + set_bottom (ท่อนล่าง) — ค่าเริ่มต้นคัดลอกจาก top/bottom
// แล้วแก้แยกได้ ตารางเก่าที่มีแค่ top + bottom ยังใช้กับสินค้า set ได้ (fallback)
export const SET_TOP = "set_top";
export const SET_BOTTOM = "set_bottom";
export const SET_PARTS = [SET_TOP, SET_BOTTOM] as const;

// ชิปหมวดที่เลือกได้ตอนสร้างตาราง (set = 2 entry)
export const CHART_CATEGORY_CHIPS = ["top", "bottom", "dress", "set"] as const;

const ENTRY_LABELS: Record<string, string> = {
  top: "Top",
  bottom: "Bottom",
  dress: "Dress",
  set: "Set (ชุด)",
  [SET_TOP]: "Set — ท่อนบน",
  [SET_BOTTOM]: "Set — ท่อนล่าง",
};

// ชื่อที่แสดงของ entry (ไม่รู้จัก → แสดงตามเดิม)
export const entryLabel = (category: string) =>
  ENTRY_LABELS[category] ?? category;

// หมวดของ template ที่ใช้เป็นแม่แบบของ entry นี้ (set_top → top, set_bottom → bottom)
export const templateCategoryOf = (category: string) =>
  category === SET_TOP ? "top" : category === SET_BOTTOM ? "bottom" : category;

// ชิปนี้เปิดอยู่หรือไม่ (set = มีทั้ง 2 ท่อน)
export const isChipActive = (entries: SizeChartEntryForm[], chip: string) =>
  chip === "set"
    ? SET_PARTS.every((part) => entries.some((entry) => entry.category === part))
    : entries.some((entry) => entry.category === chip);

const cloneRows = (rows: SizeChartRowForm[]) => rows.map((row) => ({ ...row }));

const blankRows = (isFreesize: boolean): SizeChartRowForm[] => [
  {
    size: isFreesize ? "FREESIZE" : "",
    chest: "",
    waist: "",
    hips: "",
    length: "",
  },
];

// แถวเริ่มต้นของท่อนของ set = คัดลอกจาก top/bottom ที่กรอกไว้แล้ว (ไม่มี → แถวว่าง)
const setPartDefaultRows = (
  entries: SizeChartEntryForm[],
  part: string,
  isFreesize: boolean,
): SizeChartRowForm[] => {
  const base = entries.find(
    (entry) => entry.category === templateCategoryOf(part),
  );

  if (!base || base.rows.length === 0) return blankRows(isFreesize);

  return isFreesize
    ? [{ ...base.rows[0], size: "FREESIZE" }]
    : cloneRows(base.rows);
};

// เปิด/ปิดชิป set — เปิด = เพิ่ม set_top + set_bottom (คัดลอกจาก top/bottom), ปิด = เอาออกทั้งคู่
export const toggleSetEntries = (
  entries: SizeChartEntryForm[],
  isFreesize: boolean,
): SizeChartEntryForm[] => {
  if (isChipActive(entries, "set")) {
    return entries.filter(
      (entry) => !(SET_PARTS as readonly string[]).includes(entry.category),
    );
  }

  return [
    ...entries.filter(
      (entry) => !(SET_PARTS as readonly string[]).includes(entry.category),
    ),
    ...SET_PARTS.map((part) => ({
      category: part,
      rows: setPartDefaultRows(entries, part, isFreesize),
    })),
  ];
};

// รีเซ็ตท่อนของ set ให้เท่ากับ top/bottom ปัจจุบัน (ปุ่ม "ดึงจาก top/bottom ใหม่")
export const resyncSetEntry = (
  entries: SizeChartEntryForm[],
  part: string,
  isFreesize: boolean,
): SizeChartEntryForm[] =>
  entries.map((entry) =>
    entry.category === part
      ? { ...entry, rows: setPartDefaultRows(entries, part, isFreesize) }
      : entry,
  );

const ENTRY_ORDER = ["top", "bottom", "dress", SET_TOP, SET_BOTTOM];

// เรียง entry ให้อ่านง่าย (top, bottom, dress, set ท่อนบน, set ท่อนล่าง) — backend เรียงตามตัวอักษร
export const sortEntries = <T extends { category: string }>(entries: T[]): T[] =>
  [...entries].sort(
    (a, b) =>
      (ENTRY_ORDER.indexOf(a.category) + 1 || 99) -
      (ENTRY_ORDER.indexOf(b.category) + 1 || 99),
  );

// ท่อนของ set ที่ตารางนี้ใช้กับสินค้า set: set_top+set_bottom ถ้ามี ไม่งั้น fallback top+bottom
export const setPartsOf = (chart: BrandSizeChart): [string, string] => {
  const has = (cat: string) =>
    chart.entries.some((entry) => entry.category === cat);

  return has(SET_TOP) && has(SET_BOTTOM) ? [SET_TOP, SET_BOTTOM] : ["top", "bottom"];
};

// หมวดที่ตารางนี้มี สำหรับแสดงผล (set_top/set_bottom รวมเป็น "set" เดียว, ไม่ซ้ำ)
export const chartCategoryKeys = (chart: BrandSizeChart): string[] => {
  const keys: string[] = [];

  for (const entry of chart.entries) {
    const key = (SET_PARTS as readonly string[]).includes(entry.category)
      ? "set"
      : entry.category;

    if (!keys.includes(key)) keys.push(key);
  }

  return keys;
};

// helper: ตารางมี entry ของหมวดนั้น (พร้อมแถว) หรือไม่
const chartHasCategory = (chart: BrandSizeChart, category: string) =>
  chart.entries.some(
    (entry) => entry.category === category && entry.rows.length > 0,
  );

// set = สินค้า 1 ชุด → ตารางต้องมี entry ครบทั้งท่อนบน (top) และท่อนล่าง (bottom)
// freesize = แถวอาจว่าง (0 แถว) ได้ — ขอแค่ entry มีอยู่
export const chartMatchesCategory = (chart: BrandSizeChart, category: string) => {
  const hasCategory = (cat: string) =>
    chart.entries.some((entry) => entry.category === cat);

  if (category === "set") {
    const [first, second] = setPartsOf(chart);

    return chart.is_freesize
      ? hasCategory(first) && hasCategory(second)
      : chartHasCategory(chart, first) && chartHasCategory(chart, second);
  }

  return chart.is_freesize
    ? hasCategory(category)
    : chartHasCategory(chart, category);
};

// helper: เรียงตารางให้ตัวที่ตรงเพศ/category ขึ้นก่อน (ตัวช่วยกรอง ไม่ใช่ข้อบังคับ)
export const sortChartsForProduct = (
  charts: BrandSizeChart[],
  gender: ProductGender,
  category: string
) => {
  const score = (chart: BrandSizeChart) => {
    let value = 0;

    if (chart.gender === gender) value += 2;
    else if (chart.gender === "UNISEX") value += 1;

    if (category && chartMatchesCategory(chart, category)) {
      value += 4;
    }

    return value;
  };

  return [...charts].sort(
    (a, b) => score(b) - score(a) || a.name.localeCompare(b.name),
  );
};
