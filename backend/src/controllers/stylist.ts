import { Request, Response } from "express";
import { getStylistLooks, StylistError } from "../services/mixAndMatchService";
import { getStylistProducts } from "../services/stylistProductService";

// ────────────────────────────────────────────
// POST /stylist/looks  { occasion, refresh?, brand_id? }
// ลุค (ไม่จำกัดจำนวน) ที่ AI จับคู่จากสินค้าในร้านค้า ตามโอกาส + รูปร่างของผู้ใช้
// ────────────────────────────────────────────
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
    if (error instanceof StylistError) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error("[stylist] get looks failed:", error);
    return res.status(500).json({ message: "Internal server error" });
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
