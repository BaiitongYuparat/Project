import { prisma } from "../../lib/prisma";
import { ai, isGeminiEnabled } from "../../lib/gemini";
import { loadImageBase64 } from "../utils/imageUtils";
import { ImageView, ProductImageQualityStatus } from "@prisma/client";
import {
  getPublishedPrompt,
  renderPromptTemplate,
} from "./aiPromptRuntime";

type RecheckResult =
  | { ok: true }
  | {
      ok: false;
      reason: "NOT_FOUND" | "NOT_ALLOWED" | "UNSUPPORTED" | "TOO_SOON";
      /** วินาทีที่ต้องรออีก (เฉพาะ TOO_SOON) */
      retry_after?: number;
    };

// ข้อความ reason ที่หมายถึง "ระบบตรวจล้มเหลว" ไม่ใช่รูปไม่ผ่านจริง —
// ฝั่ง frontend ใช้แยกปุ่ม recheck (AI error) กับปุ่มแก้ไข (รูปไม่ผ่าน)
const SYSTEM_ERROR_REASONS = [
  "ระบบตรวจสอบภาพขัดข้อง กรุณาลองใหม่อีกครั้ง",
  "ระบบตรวจสอบภาพปิดให้บริการชั่วคราว",
] as const;

export const isQualitySystemError = (reason: string | null | undefined) =>
  !!reason && (SYSTEM_ERROR_REASONS as readonly string[]).includes(reason);

// เว้นระยะห่างระหว่างการกดตรวจซ้ำ (กัน spam เรียก AI)
export const RECHECK_COOLDOWN_MS = 30_000;

    
// ตรวจสอบคุณภาพรูปสินค้า

// หมวด accessories (สร้อย กำไล แหวน ต่างหู กระเป๋า หมวก เข็มขัด ผ้าพันคอ รองเท้า แว่น ฯลฯ)
// ใช้เกณฑ์ตรวจต่างจากเสื้อผ้า: ชิ้นเล็ก ถ่ายใกล้/ใส่บนตัว/วางบนพื้นผิวได้ และส่วนใหญ่สมมาตร
// (เกณฑ์ทั้งสองแบบอยู่ใน prompt PRODUCT_IMAGE_QUALITY — เลือกผ่านตัวแปร {{product_type}})
const isAccessoryCategory = (category?: string | null) => {
  const value = category?.trim().toLowerCase();
  return value === "accessories" || value === "accessory";
};

const checkProductImage = async (
  key: string,
  mimeType: string,
  view: "FRONT" | "BACK" | "LEFT" | "RIGHT",
  category?: string | null
) => {
  const productType = isAccessoryCategory(category) ? "ACCESSORY" : "CLOTHING";
  const data = await loadImageBase64(key);

  const viewDescriptions = {
    FRONT: "ด้านหน้า",
    BACK: "ด้านหลัง",
    LEFT: "ด้านซ้าย",
    RIGHT: "ด้านขวา",
  };

  const expectedView = viewDescriptions[view];

  // prompt มาจาก DB (Super Admin แก้ไขได้) — fallback ค่าเริ่มต้นใน aiPromptDefaults
  const runtime = await getPublishedPrompt("PRODUCT_IMAGE_QUALITY");
  const renderedPrompt = renderPromptTemplate(runtime.user_prompt_template, {
    view,
    view_label: expectedView,
    product_type: productType,
  });
  const promptText = runtime.system_prompt.trim()
    ? `${runtime.system_prompt.trim()}\n\n${renderedPrompt}`
    : renderedPrompt;

  const response = await ai.models.generateContent({
    model: runtime.model,
    contents: [
      { inlineData: { mimeType, data } },
      { text: promptText },
    ],
    config: {
      responseMimeType: "application/json",
      temperature: runtime.temperature,
      maxOutputTokens: runtime.max_output_tokens,
      ...(runtime.response_schema
        ? { responseSchema: runtime.response_schema }
        : {}),
    } as never,
  });

  const result = JSON.parse(response.text ?? "{}");

  const passed =
    result.product_visible === true &&
    result.product_complete === true &&
    result.clear_enough === true &&
    result.well_lit === true &&
    result.suitable_for_try_on === true &&
    result.view_correct === true &&
    result.detected_view === view;

  return {
    status: passed
      ? ProductImageQualityStatus.PASSED
      : ProductImageQualityStatus.FAILED,
    reason: result.reason as string,
  };
};


// ตรวจสอบรูปสินค้าและบันทึกผลลง Database
// จำกัดจำนวนรูปที่ตรวจพร้อมกัน — สินค้าหลายรูป (เช่น ชุดที่มี SET/TOP/BOTTOM) เคยยิงพร้อมกันหมด
// ทำให้ server กินหน่วยความจำ/แบนด์วิดท์สูงจนคำขออื่น (เช่นโหลดรายการสินค้า) ช้าหรือค้าง
const MAX_CONCURRENT_CHECKS = 3;
let activeChecks = 0;
const waitingChecks: (() => void)[] = [];

const acquireCheckSlot = async () => {
  if (activeChecks < MAX_CONCURRENT_CHECKS) {
    activeChecks++;
    return;
  }
  // ส่งต่อ slot ให้คิวถัดไปตรง ๆ (ไม่ลด activeChecks)
  await new Promise<void>((resolve) => waitingChecks.push(resolve));
};

const releaseCheckSlot = () => {
  const next = waitingChecks.shift();
  if (next) next();
  else activeChecks--;
};

type ProductImageQualityParams = {
  imageId: string;
  productId: string;
  key: string;
  mimeType: string;
  view: ImageView;
};

export const processProductImageQuality = async (
  params: ProductImageQualityParams
) => {
  await acquireCheckSlot();
  try {
    return await runProductImageQuality(params);
  } finally {
    releaseCheckSlot();
  }
};

const runProductImageQuality = async (params: ProductImageQualityParams) => {
  try {
    if (!isGeminiEnabled) {
      await prisma.productImage.updateMany({
        where: {
          id: params.imageId,
          product_id: params.productId,
          s3_key: params.key,
          quality_status: "PENDING",
        },
        data: {
          quality_status: "FAILED",
          quality_reason: SYSTEM_ERROR_REASONS[1],
          last_checked_at: new Date(),
        },
      });

      return;
    }

    const product = await prisma.product.findUnique({
      where: { id: params.productId },
      select: { category: true },
    });

    const result = await checkProductImage(
      params.key,
      params.mimeType,
      params.view,
      product?.category
    );


    const updated = await prisma.productImage.updateMany({
      where: {
        id: params.imageId,
        product_id: params.productId,
        s3_key: params.key,
        quality_status: "PENDING"
      },
      data: {
        quality_status:result.status === "PASSED" ? "PASSED" : "FAILED",
        quality_reason:(result.reason ?? "").toString().slice(0, 500) || null,
        last_checked_at: new Date(),
      },
    });

    console.log("Updated image count:", updated.count);

  } catch (error) {
     console.error("Quality check failed:", error);
     await prisma.productImage.updateMany({
      where: {
        id: params.imageId,
        product_id: params.productId,
        s3_key: params.key,
        quality_status: "PENDING",
      },
      data: {
        quality_status: "FAILED",
        quality_reason: SYSTEM_ERROR_REASONS[0],
        last_checked_at: new Date(),
      },
    });

     throw error;
  }
};

export const recheckProductImage = async (
  brandId: string,
  productId: string,
  imageId: string
): Promise<RecheckResult> => {

  // 1. ค้นหารูปภาพ โดยตรวจสอบว่าเป็นของร้านและสินค้านี้จริง
  const image = await prisma.productImage.findFirst({
    where: {
      id: imageId,
      product_id: productId,
      product: {
        brand_id: brandId,
      },
    },
    select: {
      id: true,
      s3_key: true,
      view: true,
      quality_status: true,
      last_checked_at: true,
    },
  });

  if (!image) {
    return { ok: false, reason: "NOT_FOUND" };
  }

  // 2. ตรวจสอบสถานะ
  if (image.quality_status !== "FAILED") {
    return { ok: false, reason: "NOT_ALLOWED" };
  }

  // 3. ตรวจสอบ cooldown — ตรวจล่าสุดไม่ถึง 30 วินาทีให้พักก่อน (กัน spam AI)
  const lastCheckedAt = image.last_checked_at?.getTime() ?? 0;
  const elapsed = Date.now() - lastCheckedAt;

  if (lastCheckedAt > 0 && elapsed < RECHECK_COOLDOWN_MS) {
    return {
      ok: false,
      reason: "TOO_SOON",
      retry_after: Math.ceil((RECHECK_COOLDOWN_MS - elapsed) / 1000),
    };
  }

  // 4. ตรวจสอบประเภทไฟล์
  const extension = image.s3_key.split(".").pop()?.toLowerCase();

  const mimeTypes: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  };

  const mimeType = extension ? mimeTypes[extension] : undefined;

  if (!mimeType) {
    return { ok: false, reason: "UNSUPPORTED" };
  }

  // 5. เปลี่ยนสถานะเป็น PENDING แบบ Atomic (พร้อมตรึงเวลา cooldown)
  const updated = await prisma.productImage.updateMany({
    where: {
      id: imageId,
      product_id: productId,
      quality_status: "FAILED",
    },
    data: {
      quality_status: "PENDING",
      quality_reason: null,
      last_checked_at: new Date(),
    },
  });



  // 6. เริ่ม AI ตรวจสอบแบบไม่ต้องรอผล
  void processProductImageQuality({
    imageId: image.id,
    productId,
    key: image.s3_key,
    mimeType,
    view: image.view,
  }).catch((error) => {
    console.error("Background recheck error:", error);
  });

  return { ok: true };
};