import type { AIPromptFeatureKey } from "../../../types/prompt";

// label ไทยของแต่ละฟีเจอร์ AI — ใช้เป็น badge/คำอธิบายเสริมในหน้ารายการ
export const FEATURE_LABEL: Record<AIPromptFeatureKey, string> = {
  BODY_IMAGE_QUALITY: "ตรวจรูปผู้ใช้",
  PRODUCT_IMAGE_QUALITY: "ตรวจรูปสินค้า",
  BODY_TYPE_ANALYSIS: "วิเคราะห์รูปร่าง",
  MIX_AND_MATCH: "Mix & Match",
  IMAGE_SEARCH: "ค้นหาด้วยรูป",
  IMAGE_SEARCH_RERANK: "ค้นหาด้วยรูป (เทียบรูป)",
};

export const TEMPERATURE_RANGE = { min: 0, max: 2, step: 0.1 };
export const MAX_OUTPUT_TOKENS_RANGE = { min: 256, max: 8192, step: 128 };

export const MODEL_OPTIONS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
];

// ตัวแปร {{name}} ใน template — ใช้ทั้ง validation และไฮไลต์ใน preview
// ไม่นับ {{else}} ซึ่งเป็นส่วนหนึ่งของ {{#if ...}}...{{else}}...{{/if}}
export const TEMPLATE_VARIABLE_PATTERN = /\{\{\s*(?!else\s*\}\})([\w.]+)\s*\}\}/g;

// ชื่อตัวแปรที่ใช้ในเงื่อนไข {{#if name == VALUE}} — นับว่าใช้ใน template แล้ว
export const CONDITION_VARIABLE_PATTERN = /\{\{#if\s+([\w.]+)\s*==/g;

export const TABS = ["edit", "preview", "history", "test"] as const;
export type PromptTab = (typeof TABS)[number];

export const TAB_LABEL: Record<PromptTab, string> = {
  edit: "แก้ไข",
  preview: "พรีวิว",
  history: "ประวัติเวอร์ชัน",
  test: "ทดสอบกับ AI",
};

export const STATUS_FILTER_LABEL = {
  ALL: "ทั้งหมด",
  PUBLISHED: "เผยแพร่แล้ว",
  DRAFT: "ฉบับร่าง",
} as const;

export type StatusFilter = keyof typeof STATUS_FILTER_LABEL;

// ---------- ตัวเลือก dropdown ในแท็บ "ทดสอบกับ AI" ----------
export type TestSelectOption = { value: string; label: string };

const GENDER_OPTIONS: TestSelectOption[] = [
  { value: "FEMALE", label: "หญิง (FEMALE)" },
  { value: "MALE", label: "ชาย (MALE)" },
];

const PRODUCT_TYPE_OPTIONS: TestSelectOption[] = [
  { value: "CLOTHING", label: "เสื้อผ้า (CLOTHING)" },
  { value: "ACCESSORY", label: "เครื่องประดับ/accessories (ACCESSORY)" },
];

const VIEW_LABEL_TH: Record<string, string> = {
  front: "ด้านหน้า",
  left: "ด้านซ้าย",
  back: "ด้านหลัง",
  right: "ด้านขวา",
};

const VIEW_CODES = ["front", "left", "back", "right"] as const;

/**
 * ตัวแปรที่ต้องเลือกจาก dropdown แทนการพิมพ์ — คืน null ถ้าเป็นช่องพิมพ์ปกติ
 * - gender → หญิง/ชาย, product_type → CLOTHING/ACCESSORY
 * - angle / view → front, left, back, right (ใช้ตัวพิมพ์ตามตัวอย่างของ prompt เช่น front หรือ FRONT)
 */
export const getTestSelectOptions = (
  name: string,
  example?: string
): TestSelectOption[] | null => {
  if (name === "gender") return GENDER_OPTIONS;
  if (name === "product_type") return PRODUCT_TYPE_OPTIONS;

  if (name === "angle" || name === "view") {
    const upper = !!example && example === example.toUpperCase();
    return VIEW_CODES.map((code) => ({
      value: upper ? code.toUpperCase() : code,
      label: `${upper ? code.toUpperCase() : code} — ${VIEW_LABEL_TH[code]}`,
    }));
  }

  return null;
};

/** ชื่อไทยของมุม (ใช้เติม view_label อัตโนมัติเมื่อเลือก view) */
export const getViewLabelTh = (code: string) =>
  VIEW_LABEL_TH[code.toLowerCase()] ?? "";

// {{#if name == VALUE}}...{{else}}...{{/if}} — ต้องตรงกับ resolvePromptConditionals ฝั่ง backend
const CONDITIONAL_PATTERN =
  /\{\{#if\s+([\w.]+)\s*==\s*([^}\s]+)\s*\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g;

export const resolvePromptConditionals = (
  template: string,
  values: Map<string, string>
): string =>
  template.replace(
    CONDITIONAL_PATTERN,
    (_match, name: string, expected: string, whenTrue: string, whenFalse?: string) =>
      (values.get(name) ?? "").trim().toUpperCase() ===
      expected.trim().toUpperCase()
        ? whenTrue
        : (whenFalse ?? "")
  );
