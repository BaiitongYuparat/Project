import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../lib/httpError";
import { lookKeyOf, normalizeOccasion } from "./mixAndMatchService";
import { PUBLIC_PRODUCT_WHERE } from "./productService";

// ลุคที่ผู้ใช้กดถูกใจจาก AI Stylist (Mix & Match) — ตาราง stylist_liked_looks
// แยกจากลุคของ Visual Try-On (try_on_logs.saved_at)

export class LikedLookError extends HttpError {}

/** ถูกใจครบ MAX_LOOKS แล้ว — ผู้ใช้ต้องยืนยันให้ลบลุคเก่าสุดอัตโนมัติ หรือไปลบเอง */
export class LikedLooksFullError extends LikedLookError {
  constructor() {
    super(409, `ถูกใจได้สูงสุด ${MAX_LOOKS} ลุค โดยที่ลุคเก่าจะถูกลบอัตโนมัติ`);
  }
}

// ลุคหนึ่ง = top+bottom หรือ dress/set + เครื่องประดับไม่เกิน 2 → ไม่เกิน 4 ชิ้น (เผื่อไว้ 6)
const MAX_ITEMS = 6;
const MAX_LOOKS = 100;

const likedLookSelect = {
  id: true,
  name: true,
  occasion: true,
  reason: true,
  items: true,
  created_at: true,
} satisfies Prisma.StylistLikedLookSelect;

/** ชุดสินค้าเดียวกัน (ไม่สนลำดับ) = ลุคเดียวกัน */
export const likedLookKey = lookKeyOf;

type LikedLookRow = Prisma.StylistLikedLookGetPayload<{ select: typeof likedLookSelect }>;

export type LikedLookItem = { product_id: string; color_id: string | null };

/** อ่าน items จากคำขอ: ต้องมี product_id เป็นข้อความ, color_id ไม่มี = null, ตัดชิ้นซ้ำ */
const parseItems = (raw: unknown): LikedLookItem[] => {
  if (!Array.isArray(raw)) return [];
  const byProduct = new Map<string, LikedLookItem>();
  for (const entry of raw) {
    const productId = (entry as { product_id?: unknown } | null)?.product_id;
    const colorId = (entry as { color_id?: unknown } | null)?.color_id;
    if (typeof productId !== "string" || !productId || byProduct.has(productId)) continue;
    byProduct.set(productId, { product_id: productId, color_id: typeof colorId === "string" && colorId ? colorId : null });
  }
  return [...byProduct.values()];
};

export const listLikedLooks = (userId: string) =>
  prisma.stylistLikedLook.findMany({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
    take: MAX_LOOKS,
    select: likedLookSelect,
  });

export const likeLook = async (
  userId: string,
  input: { name?: unknown; occasion?: unknown; reason?: unknown; items?: unknown },
  options: { replaceOldest?: boolean } = {},
): Promise<{ look: LikedLookRow; removedIds: string[] }> => {
  const items = parseItems(input.items);
  const productIds = items.map((item) => item.product_id);
  if (productIds.length === 0 || productIds.length > MAX_ITEMS) {
    throw new LikedLookError(400, `ลุคต้องมีสินค้า 1–${MAX_ITEMS} ชิ้น`);
  }
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 60) : "";
  const occasion = typeof input.occasion === "string" ? normalizeOccasion(input.occasion.trim()).slice(0, 40) : "";
  if (!name || !occasion) throw new LikedLookError(400, "ข้อมูลลุคไม่ครบ");
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 300) : "";

  // สินค้าทุกชิ้นต้องมีจริงและลูกค้าเห็นได้ — กันยิง API ตรงด้วย id มั่ว
  const visible = await prisma.product.count({ where: { id: { in: productIds }, ...PUBLIC_PRODUCT_WHERE } });
  if (visible !== productIds.length) {
    throw new LikedLookError(400, "มีสินค้าในลุคนี้ที่ไม่มีอยู่หรือไม่ได้วางขายแล้ว");
  }

  const lookKey = likedLookKey(productIds);
  return prisma.$transaction(async (tx) => {
    // กันกดถูกใจพร้อมกันหลายคำขอของ user เดียวกัน จนนับ count ผิดและเกินเพดาน
    const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`
      SELECT pg_try_advisory_xact_lock(hashtextextended(${`stylist-like:${userId}`}, 0)) AS locked`;
    if (!lock?.locked) throw new LikedLookError(429, "กำลังบันทึกอยู่ กรุณารอสักครู่");

    // ถูกใจชุดเดิมซ้ำ → คืนแถวเดิม (ไม่นับเพิ่ม)
    const existing = await tx.stylistLikedLook.findUnique({
      where: { user_id_look_key: { user_id: userId, look_key: lookKey } },
      select: likedLookSelect,
    });
    if (existing) return { look: existing, removedIds: [] };

    // ครบเพดาน → ยืนยันแล้วลบลุคเก่าสุดให้เหลือที่ว่าง 1 ลุค / ไม่ยืนยัน → เพิ่มไม่ได้
    const count = await tx.stylistLikedLook.count({ where: { user_id: userId } });
    let removedIds: string[] = [];
    if (count >= MAX_LOOKS) {
      if (!options.replaceOldest) throw new LikedLooksFullError();
      const oldest = await tx.stylistLikedLook.findMany({
        where: { user_id: userId },
        orderBy: { created_at: "asc" },
        take: count - MAX_LOOKS + 1,
        select: { id: true },
      });
      removedIds = oldest.map((row) => row.id);
      await tx.stylistLikedLook.deleteMany({ where: { id: { in: removedIds }, user_id: userId } });
    }

    const look = await tx.stylistLikedLook.create({
      data: {
        user_id: userId,
        name,
        occasion,
        reason,
        items: items as unknown as Prisma.InputJsonValue,
        look_key: lookKey,
      },
      select: likedLookSelect,
    });
    return { look, removedIds };
  });
};

export const unlikeLook = async (userId: string, id: string) => {
  const { count } = await prisma.stylistLikedLook.deleteMany({ where: { id, user_id: userId } });
  if (count === 0) throw new LikedLookError(404, "ไม่พบลุคนี้");
};