/**
 * หุ่นช่างตัด (dress form) — คำนวณพิกัดทั้งหมดจากค่าวัดจริง (นิ้ว) + body type
 * ไม่มีการวาดรูปทรงตายตัวแยกรูป: เปลี่ยนค่าวัดหรือ body type → path เปลี่ยนทันที
 *
 * หลักการวาด
 * - ครึ่งขวาเป็น cubic Bézier เส้นเดียว: คอ → ไหล่ → อก → เอว → สะโพก → ชายล่าง
 * - จุดควบคุมมาจาก anchor ข้างเคียง (Catmull-Rom → Bézier) เส้นจึงต่อกันลื่น ไม่หักมุม
 * - ครึ่งซ้าย mirror ด้วยการกลับเครื่องหมาย (cx + r → cx - r) จากค่าเดียวกัน
 */

export type DressFormMeasurement = number | string | null | undefined;

export type DressFormInput = {
  /** รอบอก (นิ้ว) — รับได้ทั้ง number และ string จาก Decimal ของ Prisma */
  bust: DressFormMeasurement;
  /** รอบเอว (นิ้ว) */
  waist: DressFormMeasurement;
  /** รอบสะโพก (นิ้ว) */
  hip: DressFormMeasurement;
  /** ผลวิเคราะห์จาก AI: hourglass | pear | apple | rectangle | inverted_triangle | oval | trapezoid */
  bodyType?: string | null;
};

type Point = { x: number; y: number };
type CubicSegment = { c1: Point; c2: Point; to: Point };

export type DressFormRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
};

export type DressFormTape = {
  key: "bust" | "waist" | "hip";
  y: number;
  rx: number;
  label: string;
  value: string;
};

export type DressFormLabel = {
  key: DressFormTape["key"];
  x: number;
  y: number;
  label: string;
  value: string;
};

export type DressFormConnector = {
  key: DressFormTape["key"];
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type DressFormShape = {
  width: number;
  height: number;
  cx: number;
  bodyType: string;
  /** รัศมีที่คำนวณได้จริง — ใช้ทดสอบ/ดีบักได้ */
  radii: {
    neck: number;
    shoulder: number;
    bust: number;
    waist: number;
    hip: number;
    hem: number;
  };
  y: typeof Y;
  bodyPath: string;
  leftHighlightPath: string;
  seams: {
    center: { x: number; y1: number; y2: number };
    shoulderRight: string;
    shoulderLeft: string;
    princessRight: string;
    princessLeft: string;
  };
  tapes: DressFormTape[];
  connectors: DressFormConnector[];
  labels: DressFormLabel[];
  headBase: DressFormRect;
  headKnob: DressFormRect;
  post: DressFormRect;
  baseEllipse: { cx: number; cy: number; rx: number; ry: number };
  shadowEllipse: { cx: number; cy: number; rx: number; ry: number };
};

// ---------- layout ----------
const CX = 150;
const VIEW_W = 400;
const VIEW_H = 470;

// y ของแต่ละจุดบนลำตัว (บน → ล่าง)
const Y = {
  neckTop: 80,
  shoulder: 114,
  bust: 172,
  waist: 248,
  hip: 312,
  hem: 366,
  postTop: 352,
  baseY: 434,
  shadowY: 448,
} as const;

const TAPE_RY = 9;
const TAPE_TICK_RY = 13;
const LABEL_W = 100;
const LABEL_H = 30;

/** ค่าเริ่มต้น (นิ้ว) — ใช้วาดรูปทรงเฉพาะตอนที่ค่าวัดยังไม่ถูกส่งมา (ป้ายจะแสดง — แทนตัวเลข) */
const FALLBACK_INCHES = { bust: 34, waist: 27, hip: 37 } as const;

/** สเกลนิ้วรอบตัว → รัศมี px (r = เส้นรอบวง / 2π) */
const PX_PER_INCH = 10.8;
const circleRadius = (inches: number) =>
  (inches * PX_PER_INCH) / (2 * Math.PI);

// ---------- body type → ตัวคูณรูปทรง ----------
type ShapeProfile = {
  shoulder: number;
  bust: number;
  waist: number;
  hip: number;
  hem: number;
};

const DEFAULT_PROFILE: ShapeProfile = {
  shoulder: 1.02,
  bust: 1,
  waist: 1,
  hip: 1,
  hem: 1,
};

/**
 * ตัวคูณต่อ body type — ใช้ "เน้น" ลักษณะที่ AI จัดกลุ่มให้
 * (ค่าฐานยังมาจากค่าวัดจริงทุกครั้ง จึงไม่มีรูปตายตัว)
 */
const BODY_TYPE_PROFILES: Record<string, ShapeProfile> = {
  hourglass: { shoulder: 1.03, bust: 1.04, waist: 0.92, hip: 1.04, hem: 1.0 },
  pear: { shoulder: 0.94, bust: 0.96, waist: 0.99, hip: 1.12, hem: 1.12 },
  apple: { shoulder: 1.0, bust: 1.06, waist: 1.1, hip: 0.97, hem: 0.96 },
  rectangle: { shoulder: 1.02, bust: 1.01, waist: 1.1, hip: 1.01, hem: 1.0 },
  inverted_triangle: {
    shoulder: 1.14,
    bust: 1.05,
    waist: 1.02,
    hip: 0.93,
    hem: 0.92,
  },
  oval: { shoulder: 1.0, bust: 1.04, waist: 1.12, hip: 0.97, hem: 0.95 },
  trapezoid: { shoulder: 1.1, bust: 1.04, waist: 0.99, hip: 0.96, hem: 0.95 },
};

const normalizeBodyType = (bodyType?: string | null) =>
  (bodyType ?? "").trim().toLowerCase().replace(/\s+/g, "_");

// ---------- helpers ----------
const round = (value: number) => Math.round(value * 100) / 100;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const parseInches = (value: DressFormMeasurement): number | null => {
  const num =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(num) && num > 0 ? num : null;
};

const mirrorPoint = (point: Point): Point => ({ x: 2 * CX - point.x, y: point.y });

const mirrorSegment = (segment: CubicSegment): CubicSegment => ({
  c1: mirrorPoint(segment.c1),
  c2: mirrorPoint(segment.c2),
  to: mirrorPoint(segment.to),
});

const pointText = (point: Point) => `${round(point.x)} ${round(point.y)}`;

const segmentText = (segment: CubicSegment) =>
  `C ${pointText(segment.c1)} ${pointText(segment.c2)} ${pointText(segment.to)}`;

const pathFrom = (start: Point, segments: CubicSegment[]) =>
  [`M ${pointText(start)}`, ...segments.map(segmentText)].join(" ");

/**
 * Catmull-Rom → cubic Bézier: จุดควบคุมของแต่ละช่วงอิง anchor ก่อนหน้า/ถัดไป
 * (p2 − p0) / 6 ทำให้เส้นผ่านทุก anchor และ tangent ต่อเนื่องกัน (G1)
 */
const toSegments = (anchors: Point[]): CubicSegment[] => {
  const last = anchors.length - 1;
  // phantom ปลายทั้งสองข้าง → tangent แนวตั้งที่คอและชายล่าง
  const points: Point[] = [
    { x: anchors[0].x, y: anchors[0].y - 36 },
    ...anchors,
    { x: anchors[last].x, y: anchors[last].y + 32 },
  ];

  const segments: CubicSegment[] = [];
  for (let i = 0; i < last; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const p2 = points[i + 2];
    const p3 = points[i + 3];

    segments.push({
      c1: {
        x: p1.x + (p2.x - p0.x) / 6,
        y: p1.y + (p2.y - p0.y) / 6,
      },
      c2: {
        x: p2.x + (p1.x - p3.x) / 6,
        y: p2.y + (p1.y - p3.y) / 6,
      },
      to: { x: p2.x, y: p2.y },
    });
  }
  return segments;
};

const inchText = (value: number) =>
  `${Number.isInteger(value) ? value : value.toFixed(1)}″`;

// ---------- main ----------
export function buildDressFormShape(input: DressFormInput): DressFormShape {
  const measured = {
    bust: parseInches(input.bust),
    waist: parseInches(input.waist),
    hip: parseInches(input.hip),
  };
  const bustIn = measured.bust ?? FALLBACK_INCHES.bust;
  const waistIn = measured.waist ?? FALLBACK_INCHES.waist;
  const hipIn = measured.hip ?? FALLBACK_INCHES.hip;

  const bodyType = normalizeBodyType(input.bodyType);
  const profile = BODY_TYPE_PROFILES[bodyType] ?? DEFAULT_PROFILE;

  // รัศมีจากค่าวัดจริง (นิ้ว → px) แล้ว "เน้น" ตาม body type
  const bustBase = circleRadius(bustIn);
  const hipBase = circleRadius(hipIn);

  const bustR = clamp(bustBase * profile.bust, 28, 88);
  const hipR = clamp(hipBase * profile.hip, 26, 88);
  const waistR = clamp(
    circleRadius(waistIn) * profile.waist,
    20,
    Math.min(bustR, hipR) * 1.16,
  );
  const shoulderR = clamp(bustBase * 1.14 * profile.shoulder, 30, 92);
  const hemR = clamp(hipBase * 0.86 * profile.hem, 24, 90);
  const neckR = clamp(bustBase * 0.34, 9, 24);

  // ---------- ลำตัว: ครึ่งขวา (top → bottom) ----------
  const rightAnchors: Point[] = [
    { x: CX + neckR, y: Y.neckTop },
    { x: CX + shoulderR, y: Y.shoulder },
    { x: CX + bustR, y: Y.bust },
    { x: CX + waistR, y: Y.waist },
    { x: CX + hipR, y: Y.hip },
    { x: CX + hemR, y: Y.hem },
  ];
  const rightSegments = toSegments(rightAnchors);

  // ครึ่งซ้าย = mirror ของครึ่งขวา (cx + r → cx - r)
  const leftAnchors = rightAnchors.map(mirrorPoint);
  const leftSegments = rightSegments.map(mirrorSegment);

  // ไล่กลับจากซ้ายล่างขึ้นซ้ายบน (สลับจุดควบคุมของแต่ละช่วง)
  const leftSegmentsReversed = leftSegments
    .map((segment, index) => ({
      c1: segment.c2,
      c2: segment.c1,
      to: leftAnchors[index],
    }))
    .reverse();

  const hemLeft = leftAnchors[leftAnchors.length - 1];

  const bodyPath = [
    pathFrom(rightAnchors[0], rightSegments),
    `C ${round(CX + hemR * 0.92)} ${round(Y.hem + 8)}`,
    `${round(CX - hemR * 0.92)} ${round(Y.hem + 8)}`,
    pointText(hemLeft),
    ...leftSegmentsReversed.map(segmentText),
    "Z",
  ].join(" ");

  // ครึ่งซ้ายที่ปิดที่แกนกลาง — ใช้พิกัดชุดเดียวกับ bodyPath
  const leftHighlightPath = [
    `M ${CX} ${Y.neckTop}`,
    `L ${pointText(leftAnchors[0])}`,
    ...leftSegments.map(segmentText),
    `L ${CX} ${Y.hem}`,
    "Z",
  ].join(" ");

  // ---------- ตะเข็บเจ้าหญิง (อิงรัศมีของแต่ละระดับ) ----------
  const princessAnchors = (sign: 1 | -1): Point[] => [
    { x: CX + sign * shoulderR * 0.5, y: Y.shoulder + 2 },
    { x: CX + sign * bustR * 0.56, y: Y.bust },
    { x: CX + sign * waistR * 0.46, y: Y.waist },
    { x: CX + sign * hipR * 0.5, y: Y.hip },
    { x: CX + sign * hemR * 0.64, y: Y.hem },
  ];

  const princessRight = pathFrom(
    princessAnchors(1)[0],
    toSegments(princessAnchors(1)),
  );
  const princessLeft = pathFrom(
    princessAnchors(-1)[0],
    toSegments(princessAnchors(-1)),
  );

  // ---------- แนวไหล่ ----------
  const shoulderRight = `M ${round(CX + neckR * 0.55)} ${Y.neckTop + 3} L ${round(
    CX + shoulderR * 0.9,
  )} ${Y.shoulder - 1}`;
  const shoulderLeft = `M ${round(CX - neckR * 0.55)} ${Y.neckTop + 3} L ${round(
    CX - shoulderR * 0.9,
  )} ${Y.shoulder - 1}`;

  // ---------- สายวัด 3 เส้น ----------
  const tapeLevels: Array<{
    key: DressFormTape["key"];
    y: number;
    rx: number;
    label: string;
    value: number | null;
  }> = [
    { key: "bust", y: Y.bust, rx: bustR, label: "อก", value: measured.bust },
    { key: "waist", y: Y.waist, rx: waistR, label: "เอว", value: measured.waist },
    { key: "hip", y: Y.hip, rx: hipR, label: "สะโพก", value: measured.hip },
  ];

  const tapes: DressFormTape[] = tapeLevels.map(({ key, y, rx, label, value }) => ({
    key,
    y,
    rx,
    label,
    value: value === null ? "—" : inchText(value),
  }));

  // ป้ายฝั่งขวา — เรียงแนวเดียวกัน อ้างจากรัศมีที่กว้างที่สุด
  const maxRadius = Math.max(bustR, waistR, hipR, shoulderR);
  const labelX = Math.round(CX + maxRadius + 22);

  const connectors: DressFormConnector[] = tapes.map((tape) => ({
    key: tape.key,
    x1: round(CX + tape.rx),
    y1: tape.y,
    x2: labelX,
    y2: tape.y,
  }));

  const labels: DressFormLabel[] = tapes.map((tape) => ({
    key: tape.key,
    x: labelX,
    y: tape.y - LABEL_H / 2,
    label: tape.label,
    value: tape.value,
  }));

  // ---------- หัวหุ่นไม้ / ขาตั้ง ----------
  const headWidth = neckR * 1.9;
  const knobWidth = neckR * 1.05;

  const headBase: DressFormRect = {
    x: round(CX - headWidth / 2),
    y: Y.neckTop - 14,
    width: round(headWidth),
    height: 14,
    rx: 5,
  };
  const headKnob: DressFormRect = {
    x: round(CX - knobWidth / 2),
    y: Y.neckTop - 27,
    width: round(knobWidth),
    height: 13,
    rx: 6,
  };

  const post: DressFormRect = {
    x: CX - 7,
    y: Y.postTop,
    width: 14,
    height: Y.baseY - Y.postTop,
    rx: 2,
  };

  return {
    width: VIEW_W,
    height: VIEW_H,
    cx: CX,
    bodyType: bodyType || "unknown",
    radii: {
      neck: round(neckR),
      shoulder: round(shoulderR),
      bust: round(bustR),
      waist: round(waistR),
      hip: round(hipR),
      hem: round(hemR),
    },
    y: Y,
    bodyPath,
    leftHighlightPath,
    seams: {
      center: { x: CX, y1: Y.neckTop, y2: Y.hem },
      shoulderRight,
      shoulderLeft,
      princessRight,
      princessLeft,
    },
    tapes,
    connectors,
    labels,
    headBase,
    headKnob,
    post,
    baseEllipse: { cx: CX, cy: Y.baseY, rx: 46, ry: 11 },
    shadowEllipse: { cx: CX, cy: Y.shadowY, rx: 82, ry: 15 },
  };
}

export const DRESS_FORM_LABEL_WIDTH = LABEL_W;
export const DRESS_FORM_LABEL_HEIGHT = LABEL_H;
export const DRESS_FORM_TAPE_RY = TAPE_RY;
export const DRESS_FORM_TAPE_TICK_RY = TAPE_TICK_RY;
