import { Request, Response } from "express";
import {
  AIPromptError,
  activateVersion,
  discardDraft,
  getPrompt,
  listPrompts,
  listVersions,
  parseDraftInput,
  publishPrompt,
  restoreVersion,
  saveDraft,
} from "../services/aiPromptService";
import { runPromptTest, type TestPayload } from "../services/aiPromptTest";

const handleError = (res: Response, error: unknown) => {
  if (error instanceof AIPromptError) {
    return res.status(error.statusCode).json({ error: error.message });
  }

  console.error("[AIPrompt] unexpected error:", error);
  return res.status(500).json({ error: "เกิดข้อผิดพลาดภายในระบบ" });
};

export const getPromptsController = async (_req: Request, res: Response) => {
  try {
    const prompts = await listPrompts();
    return res.json(prompts);
  } catch (error) {
    return handleError(res, error);
  }
};

export const getPromptController = async (req: Request, res: Response) => {
  try {
    const prompt = await getPrompt(String(req.params.id));
    return res.json(prompt);
  } catch (error) {
    return handleError(res, error);
  }
};

export const savePromptDraftController = async (req: Request, res: Response) => {
  try {
    const adminId = req.admin!.id;
    const input = parseDraftInput(req.body ?? {});
    const prompt = await saveDraft(String(req.params.id), input, adminId);
    return res.json(prompt);
  } catch (error) {
    return handleError(res, error);
  }
};

export const publishPromptController = async (req: Request, res: Response) => {
  try {
    const adminId = req.admin!.id;
    const changeNote =
      typeof req.body?.change_note === "string" ? req.body.change_note : null;
    const result = await publishPrompt(
      String(req.params.id),
      changeNote,
      adminId
    );
    return res.json(result);
  } catch (error) {
    return handleError(res, error);
  }
};

export const getPromptVersionsController = async (
  req: Request,
  res: Response
) => {
  try {
    const versions = await listVersions(String(req.params.id));
    return res.json(versions);
  } catch (error) {
    return handleError(res, error);
  }
};

export const restorePromptVersionController = async (
  req: Request,
  res: Response
) => {
  try {
    const adminId = req.admin!.id;
    const prompt = await restoreVersion(
      String(req.params.id),
      String(req.params.versionId),
      adminId
    );
    return res.json(prompt);
  } catch (error) {
    return handleError(res, error);
  }
};

// DELETE /admin/ai-prompts/:id/draft — ลบฉบับร่าง (ทิ้งการแก้ไขที่ยังไม่เผยแพร่)
export const discardPromptDraftController = async (req: Request, res: Response) => {
  try {
    const prompt = await discardDraft(String(req.params.id), req.admin!.id);
    return res.json(prompt);
  } catch (error) {
    return handleError(res, error);
  }
};

// POST /admin/ai-prompts/:id/versions/:versionId/activate — เลือกเวอร์ชันที่ AI ใช้งานจริง
export const activatePromptVersionController = async (
  req: Request,
  res: Response
) => {
  try {
    const adminId = req.admin!.id;
    const prompt = await activateVersion(
      String(req.params.id),
      String(req.params.versionId),
      adminId
    );
    return res.json(prompt);
  } catch (error) {
    return handleError(res, error);
  }
};

// POST /admin/ai-prompts/:id/test (multipart)
// field "payload" = JSON string ของ draft + ค่าตัวแปร ({ values })
// ไฟล์รูปใช้ชื่อ field ตรงกับชื่อตัวแปร (เช่น image)
export const testPromptController = async (req: Request, res: Response) => {
  try {
    let payload: TestPayload | null = null;

    if (typeof req.body?.payload === "string" && req.body.payload.trim()) {
      try {
        payload = JSON.parse(req.body.payload);
      } catch {
        throw new AIPromptError("payload ต้องเป็น JSON ที่ถูกต้อง");
      }
    }

    const files = new Map<string, { buffer: Buffer; mimetype: string }>();
    const uploaded = (req.files as Express.Multer.File[] | undefined) ?? [];
    for (const file of uploaded) {
      files.set(file.fieldname, {
        buffer: file.buffer,
        mimetype: file.mimetype,
      });
    }

    const result = await runPromptTest({
      promptId: String(req.params.id),
      payload,
      files,
    });

    return res.json(result);
  } catch (error) {
    return handleError(res, error);
  }
};
