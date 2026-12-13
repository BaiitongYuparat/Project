import { HttpError } from "../../../lib/httpError";
import { prisma } from "../../../lib/prisma";

// ลุคที่ผู้ใช้บันทึกจากหน้า Visual Try-On (ปุ่ม "บันทึกเป็นลุค/ชุด")
// 1 ลุค = 1 ภาพ = 1 แถวใน try_on_logs ที่ saved_at ไม่ว่าง — ลบลุคแล้วภาพยังอยู่ในประวัติการลอง

export class SavedLookError extends HttpError {}

const MAX_NAME_LENGTH = 40;
const MAX_LOOKS = 100;

export interface SavedTryOnLook {
  id: string;
  name: string;
  saved_at: Date;
  view: string | null;
  items: { product_id: string; color_id: string | null }[];
  model_id: string | null;
  model_name: string | null;
}

const toItems = (raw: unknown): SavedTryOnLook["items"] =>
  Array.isArray(raw)
    ? raw.flatMap((r) =>
        r && typeof r.product_id === "string"
          ? [{ product_id: r.product_id, color_id: typeof r.color_id === "string" ? r.color_id : null }]
          : [],
      )
    : [];

export const listSavedTryOnLooks = async (userId: string): Promise<SavedTryOnLook[]> => {
  const logs = await prisma.tryOnLog.findMany({
    where: { user_id: userId, status: "SUCCESS", saved_at: { not: null } },
    orderBy: { saved_at: "desc" },
    take: MAX_LOOKS,
    select: { id: true, look_name: true, saved_at: true, view: true, items: true, model_id: true },
  });

  const modelIds = [...new Set(logs.flatMap((l) => (l.model_id ? [l.model_id] : [])))];
  const models = modelIds.length
    ? await prisma.model.findMany({ where: { id: { in: modelIds } }, select: { id: true, name: true } })
    : [];
  const modelName = new Map(models.map((m) => [m.id, m.name]));

  return logs.map((log) => ({
    id: log.id,
    name: log.look_name ?? "ลุค",
    saved_at: log.saved_at!,
    view: log.view?.toLowerCase() ?? null,
    items: toItems(log.items),
    model_id: log.model_id,
    model_name: log.model_id ? (modelName.get(log.model_id) ?? null) : null,
  }));
};

/** บันทึกภาพลองสวมเป็นลุค — เฉพาะงานของตัวเองที่สร้างสำเร็จแล้ว (บันทึกซ้ำ = เปลี่ยนชื่อ) */
export const saveTryOnLook = async (userId: string, tryOnId: string, rawName: unknown) => {
  const name = typeof rawName === "string" ? rawName.trim().slice(0, MAX_NAME_LENGTH) : "";
  if (!name) throw new SavedLookError(400, "กรุณาตั้งชื่อลุค");

  const log = await prisma.tryOnLog.findFirst({
    where: { id: tryOnId, user_id: userId },
    select: { status: true, saved_at: true },
  });
  if (!log) throw new SavedLookError(404, "ไม่พบภาพลองสวมนี้");
  if (log.status !== "SUCCESS") throw new SavedLookError(400, "ภาพยังสร้างไม่เสร็จ บันทึกเป็นลุคไม่ได้");

  await prisma.tryOnLog.update({
    where: { id: tryOnId },
    data: { look_name: name, saved_at: log.saved_at ?? new Date() },
  });
};

/** เลิกบันทึกลุค — ล้างชื่อ/เวลาบันทึก (ภาพยังอยู่ในประวัติการลอง) */
export const unsaveTryOnLook = async (userId: string, tryOnId: string) => {
  const { count } = await prisma.tryOnLog.updateMany({
    where: { id: tryOnId, user_id: userId, saved_at: { not: null } },
    data: { look_name: null, saved_at: null },
  });
  if (count === 0) throw new SavedLookError(404, "ไม่พบลุคนี้");
};
