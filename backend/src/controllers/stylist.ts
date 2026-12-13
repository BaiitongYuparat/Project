import { Request, Response } from "express";
import { sendServiceError } from "../../lib/httpError";
import { getStylistLooks, StylistRateLimitError } from "../services/mixAndMatchService";
import { searchProductsByImage } from "../services/imageSearchService";
import { getStylistProducts } from "../services/stylistProductService";
import { likeLook, LikedLooksFullError, listLikedLooks, unlikeLook } from "../services/stylistLikedLookService";

// ────────────────────────────────────────────
// POST /stylist/looks  { occasion, refresh?, brand_id? }
// ลุค (ไม่จำกัดจำนวน) ที่ AI จับคู่จากสินค้าในร้านค้า ตามโอกาส + รูปร่างของผู้ใช้
// ────────────────────────────────────────────
// เกินโควตา AI → 429 + Retry-After (หน้าเว็บนับถอยหลังจากค่านี้) / อื่นๆ ตาม HttpError
const sendStylistError = (res: Response, error: unknown, label: string) => {
  if (error instanceof StylistRateLimitError) {
    res.setHeader("Retry-After", String(error.retryAfter));
    return res.status(429).json({ message: error.message, retry_after: error.retryAfter });
  }
  return sendServiceError(res, error, label);
};

export const getStylistLooksController = async (req: Request, res: Response) => {
  try {
    const { occasion, refresh, brand_id } = req.body ?? {};

    if (typeof occasion !== "string" || !occasion.trim()) {
      return res.status(400).json({ message: "occasion is required" });
    }

    if (brand_id != null && typeof brand_id !== "string") {
      return res.status(400).json({ message: "brand_id must be a string" });
    }

    const data = await getStylistLooks(req.user!.id, occasion.trim(), {
      refresh: refresh === true,
      brandId: brand_id ?? null,
    });
    return res.status(200).json({ data });
  } catch (error) {
    return sendStylistError(res, error, "[stylist] get looks");
  }
};

// ────────────────────────────────────────────
// POST /stylist/image-search (multipart: image, brand_id?)
// ค้นหาด้วยรูปหน้า home — คืน id สินค้าในร้านที่ใกล้เคียงรูปที่สุด เรียงจากเหมือนสุด
// ────────────────────────────────────────────
export const imageSearchController = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "กรุณาแนบรูปที่ต้องการค้นหา" });
    }
    const brandId = typeof req.body?.brand_id === "string" ? req.body.brand_id : null;
    const data = await searchProductsByImage(req.user!.id, req.file, { brandId });
    return res.status(200).json({ data });
  } catch (error) {
    return sendStylistError(res, error, "[stylist] image search");
  }
};

// ────────────────────────────────────────────
// GET /stylist/products
// สินค้าจริงทุกชิ้นที่ลูกค้าเห็นได้ (ตามเพศผู้ใช้) + โอกาสที่ตรงแท็ก — โหมด "เลือกทีละชิ้น"
// ────────────────────────────────────────────
export const getStylistProductsController = async (req: Request, res: Response) => {
  try {
    const products = await getStylistProducts(req.user!.id);
    return res.status(200).json({ products });
  } catch (error) {
    console.error("[stylist] get products failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ────────────────────────────────────────────
// ลุคที่กดถูกใจจาก AI Stylist — GET / POST /stylist/liked-looks, DELETE /stylist/liked-looks/:id
// ────────────────────────────────────────────
const handleLikedLookError = (res: Response, error: unknown, action: string) =>
  sendServiceError(res, error, `[stylist] ${action} liked look`);

export const listLikedLooksController = async (req: Request, res: Response) => {
  try {
    return res.status(200).json({ data: await listLikedLooks(req.user!.id) });
  } catch (error) {
    return handleLikedLookError(res, error, "list");
  }
};

export const likeLookController = async (req: Request, res: Response) => {
  try {
    // replace_oldest: true = ผู้ใช้ยืนยันให้ลบลุคเก่าสุดเมื่อครบเพดาน
    const { look, removedIds } = await likeLook(req.user!.id, req.body ?? {}, {
      replaceOldest: req.body?.replace_oldest === true,
    });
    return res.status(201).json({ data: look, removed_ids: removedIds });
  } catch (error) {
    if (error instanceof LikedLooksFullError) {
      return res.status(409).json({ message: error.message, code: "LIKED_LOOKS_FULL" });
    }
    return handleLikedLookError(res, error, "like");
  }
};

export const unlikeLookController = async (req: Request, res: Response) => {
  try {
    await unlikeLook(req.user!.id, String(req.params.id));
    return res.status(204).end();
  } catch (error) {
    return handleLikedLookError(res, error, "unlike");
  }
};
