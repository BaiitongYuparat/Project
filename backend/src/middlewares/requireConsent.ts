import { Request, Response, NextFunction } from "express";
import { prisma } from "../../lib/prisma";

export const CONSENT_TYPES = ["body_data", "photo_analysis"] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];

const MESSAGES: Record<ConsentType, string> = {
  body_data: "กรุณายินยอมให้ใช้ข้อมูลสรีระเพื่อวิเคราะห์รูปร่างก่อนดำเนินการต่อ",
  photo_analysis: "กรุณายินยอมให้ใช้รูปภาพเพื่อสวมใส่เสมือนจริงก่อนดำเนินการต่อ",
};

export const hasConsent = async (userId: string, type: ConsentType): Promise<boolean> => {
  const consent = await prisma.userConsent.findUnique({
    where: { user_id_type: { user_id: userId, type } },
    select: { granted: true },
  });
  return consent?.granted === true;
};

/** 403 มาตรฐานเมื่อยังไม่ยินยอม — เว็บ/แอปแยกจาก 403 อื่นได้ด้วย code */
export const sendConsentRequired = (res: Response, type: ConsentType) =>
  res.status(403).json({ code: "CONSENT_REQUIRED", consent_type: type, message: MESSAGES[type] });

/** ต้องยินยอมก่อนจึงใช้ endpoint นี้ได้ (วางหลัง authMiddleware และก่อนรับไฟล์อัปโหลด) */
export const requireConsent =
  (type: ConsentType) => async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!(await hasConsent(req.user!.id, type))) return sendConsentRequired(res, type);
    } catch (error) {
      console.error("requireConsent error:", error);
      return res.status(500).json({ message: "Failed to check consent" });
    }
    return next();
  };
