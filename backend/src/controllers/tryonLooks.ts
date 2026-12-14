import { Request, Response } from "express";
import { sendServiceError } from "../../lib/httpError";
import { listSavedTryOnLooks, saveTryOnLook, unsaveTryOnLook } from "../services/tryon/savedLookService";

// ลุคที่บันทึกจากหน้า Visual Try-On (ปุ่ม "บันทึกเป็นลุค/ชุด") — เก็บใน try_on_logs (look_name, saved_at)

const handleError = (res: Response, error: unknown, action: string) =>
  sendServiceError(res, error, `[tryon] ${action} saved look`);

// GET /tryon/looks
export const listSavedLooks = async (req: Request, res: Response) => {
  try {
    return res.json(await listSavedTryOnLooks(req.user!.id));
  } catch (error) {
    return handleError(res, error, "list");
  }
};

// PUT /tryon/:id/look  { name }
export const saveLook = async (req: Request, res: Response) => {
  try {
    await saveTryOnLook(req.user!.id, String(req.params.id), req.body?.name);
    return res.status(204).end();
  } catch (error) {
    return handleError(res, error, "save");
  }
};

// DELETE /tryon/:id/look
export const unsaveLook = async (req: Request, res: Response) => {
  try {
    await unsaveTryOnLook(req.user!.id, String(req.params.id));
    return res.status(204).end();
  } catch (error) {
    return handleError(res, error, "unsave");
  }
};
