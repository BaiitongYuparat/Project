import type { Request, Response } from "express";
import { DeleteObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { AiReportCategory, AiReportStatus } from "@prisma/client";

import { prisma } from "../../lib/prisma";
import { s3 } from "../middlewares/upload";
import { getImageUrl } from "../utils/s3Utils";
import { getDayWindow } from "../services/tryon/quota";

// ตอนนี้รับเฉพาะเรื่อง "AI สร้างภาพผิดพลาด" — หมวดอื่นปิดไว้
const CATEGORIES: AiReportCategory[] = ["TRY_ON"];

const STATUSES: AiReportStatus[] = ["PENDING", "APPROVED", "REJECTED"];

// เว้นระยะกันส่งรายงานถี่เกินไป (มิลลิวินาที)
const REPORT_COOLDOWN_MS = 60 * 1000;

interface MulterS3File extends Express.Multer.File {
  key?: string;
  location?: string;
}

const REPORT_SELECT = {
  id: true,
  user_id: true,
  category: true,
  title: true,
  message: true,
  page_url: true,
  image_url: true,
  try_on_log_id: true,
  status: true,
  created_at: true,
} as const;

// ลบไฟล์ที่อัปโหลดไปแล้ว ในกรณี validation ไม่ผ่าน / เกิด error
const removeFromS3 = async (key?: string) => {
  if (!key) return;
  try {
    await s3.send(
      new DeleteObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME!,
        Key: key,
      })
    );
  } catch (err) {
    console.error("Failed to delete report screenshot, key:", key, err);
  }
};

// multer-s3 แนบ location มาให้ — ถ้าไม่มีให้ประกอบ URL เองจาก key
const screenshotUrl = (file: MulterS3File): string | null => {
  if (file.location) return file.location;
  if (!file.key) return null;
  return `https://${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${file.key}`;
};

// ยื่นรายงานปัญหาการใช้ AI — POST /ai-reports (multipart/form-data, แนบภาพได้ 1 ไฟล์)
export const createAiReport = async (req: Request, res: Response) => {
  const user = req.user!;
  const file = req.file as MulterS3File | undefined;

  try {
    const body = req.body as {
      category?: unknown;
      title?: unknown;
      message?: unknown;
      page_url?: unknown;
      try_on_log_id?: unknown;
    };

    const rawCategory =
      typeof body.category === "string" ? body.category.trim().toUpperCase() : "";
    if (!CATEGORIES.includes(rawCategory as AiReportCategory)) {
      await removeFromS3(file?.key);
      return res.status(400).json({
        error: "ตอนนี้รับแจ้งเฉพาะปัญหาภาพที่ AI สร้างผิดพลาด",
      });
    }
    const category = rawCategory as AiReportCategory;

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (title.length < 3 || title.length > 120) {
      await removeFromS3(file?.key);
      return res.status(400).json({
        error: "หัวข้อต้องมีความยาว 3–120 ตัวอักษร",
      });
    }

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (message.length < 10 || message.length > 2000) {
      await removeFromS3(file?.key);
      return res.status(400).json({
        error: "รายละเอียดต้องมีความยาว 10–2000 ตัวอักษร",
      });
    }

    // page_url เป็น path ภายในเว็บเท่านั้น (กัน URL ภายนอก/ข้อมูลแปลกปลอม)
    let pageUrl: string | null = null;
    if (typeof body.page_url === "string" && body.page_url.trim().length > 0) {
      const candidate = body.page_url.trim();
      if (candidate.length > 500 || !candidate.startsWith("/") || /\s/.test(candidate)) {
        await removeFromS3(file?.key);
        return res.status(400).json({ error: "หน้าที่พบปัญหาไม่ถูกต้อง" });
      }
      pageUrl = candidate;
    }

    // ภาพที่ถูกรายงาน (บังคับ) — ต้องเป็นภาพของผู้ใช้เองที่ gen สำเร็จและยังไม่คืนโควตา ถึงจะคืนโควตาได้เมื่ออนุมัติ
    const rawLogId = typeof body.try_on_log_id === "string" ? body.try_on_log_id.trim() : "";
    if (!rawLogId) {
      await removeFromS3(file?.key);
      return res.status(400).json({ error: "กรุณาเลือกภาพที่ต้องการรายงาน" });
    }
    const log = await prisma.tryOnLog.findFirst({
      where: { id: rawLogId, user_id: user.id, status: "SUCCESS" },
      select: { id: true, refunded_at: true, provider: true, created_at: true },
    });
    if (!log) {
      await removeFromS3(file?.key);
      return res.status(400).json({ error: "ไม่พบภาพที่ต้องการรายงาน" });
    }
    if (log.refunded_at) {
      await removeFromS3(file?.key);
      return res.status(400).json({ error: "ภาพนี้ได้รับโควตาคืนแล้ว ไม่สามารถรายงานซ้ำได้" });
    }
    // ภาพจาก cache ไม่นับโควตา และภาพก่อนวันนี้ (เที่ยงคืนเวลาไทย) ไม่มีผลต่อโควตาแล้ว → ไม่รับรายงาน
    if (log.provider === "cache") {
      await removeFromS3(file?.key);
      return res.status(400).json({ error: "ภาพนี้ไม่ได้นับโควตา จึงไม่สามารถรายงานได้" });
    }
    if (log.created_at < getDayWindow().start) {
      await removeFromS3(file?.key);
      return res.status(400).json({ error: "รายงานได้เฉพาะภาพที่สร้างในวันนี้" });
    }

    // ภาพนี้เคยถูกรายงานแล้ว (สถานะใดก็ตาม) → รายงานซ้ำไม่ได้
    const alreadyReported = await prisma.aiReport.findFirst({
      where: { try_on_log_id: log.id },
      select: { id: true },
    });
    if (alreadyReported) {
      await removeFromS3(file?.key);
      return res.status(400).json({ error: "ภาพนี้เคยถูกรายงานแล้ว ไม่สามารถรายงานซ้ำได้" });
    }
    const tryOnLogId = log.id;

    // กันสแปม: ส่งซ้ำภายใน 1 นาทีไม่ได้
    const recent = await prisma.aiReport.findFirst({
      where: {
        user_id: user.id,
        created_at: { gte: new Date(Date.now() - REPORT_COOLDOWN_MS) },
      },
      select: { id: true },
    });
    if (recent) {
      await removeFromS3(file?.key);
      return res.status(429).json({
        error: "คุณเพิ่งส่งรายงานไปเมื่อสักครู่ กรุณารอสักครู่แล้วลองใหม่",
      });
    }

    const report = await prisma.aiReport.create({
      data: {
        user_id: user.id,
        category,
        title,
        message,
        page_url: pageUrl,
        try_on_log_id: tryOnLogId,
        image_url: file ? screenshotUrl(file) : null,
      },
      select: REPORT_SELECT,
    });

    return res.status(201).json({ report });
  } catch (error) {
    console.error(error);
    await removeFromS3(file?.key);
    return res.status(500).json({ error: "ส่งรายงานไม่สำเร็จ กรุณาลองใหม่" });
  }
};

// ================= ฝั่ง Super Admin (auth ด้วย admin_token + requireSuperAdmin) =================

const ADMIN_REPORT_SELECT = {
  id: true,
  user_id: true,
  category: true,
  title: true,
  message: true,
  page_url: true,
  image_url: true,
  try_on_log_id: true,
  status: true,
  admin_note: true,
  handled_by: true,
  handled_at: true,
  created_at: true,
  updated_at: true,
} as const;

// ภาพผลลัพธ์ที่ถูกรายงาน (private S3) → presigned URL ให้หน้า admin ดูได้ (ซ่อน key ภายใน)
const REPORTED_LOG_SELECT = { select: { result_s3_key: true } } as const;

const withTryOnImage = async <T extends { tryOnLog: { result_s3_key: string | null } | null }>(
  report: T
) => {
  const { tryOnLog, ...rest } = report;
  let tryOnImageUrl: string | null = null;
  if (tryOnLog?.result_s3_key) {
    try {
      tryOnImageUrl = await getImageUrl(tryOnLog.result_s3_key, 86400);
    } catch (err) {
      console.error("Failed to sign reported try-on image:", err);
    }
  }
  return { ...rest, try_on_image_url: tryOnImageUrl };
};

const keyFromUrl = (url: string): string | null => {
  try {
    return decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    return null;
  }
};

// bucket เป็น private → แปลง image_url เป็น presigned URL ให้หน้า admin แสดงรูปได้
const withSignedImage = async <T extends { image_url: string | null }>(
  report: T
): Promise<T> => {
  if (!report.image_url) return report;
  const key = keyFromUrl(report.image_url);
  if (!key) return report;

  try {
    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME!,
        Key: key,
      }),
      { expiresIn: 86400 }
    );
    return { ...report, image_url: url };
  } catch (err) {
    console.error("Failed to sign report screenshot:", err);
    return report;
  }
};

// รายการรายงานทั้งหมด (กรองตามสถานะได้) — GET /admin/ai-reports?status=PENDING
export const getAiReports = async (req: Request, res: Response) => {
  try {
    const { status } = req.query as { status?: string };

    const where =
      typeof status === "string" &&
      (STATUSES as readonly string[]).includes(status)
        ? { status: status as AiReportStatus }
        : {};

    const reports = await prisma.aiReport.findMany({
      where,
      orderBy: { created_at: "desc" },
      select: {
        ...ADMIN_REPORT_SELECT,
        user: { select: { id: true, name: true, email: true, status: true } },
        tryOnLog: REPORTED_LOG_SELECT,
      },
    });

    const withImages = await Promise.all(
      reports.map(async (report) => withSignedImage(await withTryOnImage(report)))
    );

    return res.json(withImages);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to load AI reports" });
  }
};

// อัปเดตสถานะ/บันทึกของ Super Admin — PUT /admin/ai-reports/:id/status
// body: { status: "PENDING" | "APPROVED" | "REJECTED", admin_note?: string }
export const updateAiReportStatus = async (req: Request, res: Response) => {
  try {
    const admin = req.admin!;
    const id = req.params.id as string;
    const { status, admin_note } = req.body as {
      status?: string;
      admin_note?: string;
    };

    if (
      typeof status !== "string" ||
      !(STATUSES as readonly string[]).includes(status)
    ) {
      return res.status(400).json({ error: "Invalid status" });
    }
    const nextStatus = status as AiReportStatus;

    if (admin_note !== undefined && typeof admin_note !== "string") {
      return res.status(400).json({ error: "Invalid admin_note" });
    }
    if (typeof admin_note === "string" && admin_note.trim().length > 1000) {
      return res.status(400).json({ error: "บันทึกต้องไม่เกิน 1000 ตัวอักษร" });
    }
    const note =
      typeof admin_note === "string" && admin_note.trim().length > 0
        ? admin_note.trim()
        : undefined;

    const existing = await prisma.aiReport.findUnique({
      where: { id },
      select: { id: true, status: true, try_on_log_id: true },
    });
    if (!existing) {
      return res.status(404).json({ error: "AI report not found" });
    }

    // อนุมัติ = คืนโควตา gen รูปของภาพที่ถูกรายงาน; ถอนอนุมัติ = ตัดโควตากลับ
    const updated = await prisma.$transaction(async (tx) => {
      if (existing.try_on_log_id) {
        if (nextStatus === "APPROVED") {
          await tx.tryOnLog.updateMany({
            where: { id: existing.try_on_log_id, refunded_at: null },
            data: { refunded_at: new Date() },
          });
        } else if (existing.status === "APPROVED") {
          // ถ้ายังมีรายงานอื่นของภาพเดียวกันที่อนุมัติอยู่ ให้คงการคืนไว้
          const otherApproved = await tx.aiReport.count({
            where: { try_on_log_id: existing.try_on_log_id, status: "APPROVED", id: { not: id } },
          });
          if (otherApproved === 0) {
            await tx.tryOnLog.update({
              where: { id: existing.try_on_log_id },
              data: { refunded_at: null },
            });
          }
        }
      }

      return tx.aiReport.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(note !== undefined ? { admin_note: note } : {}),
          // กลับไป PENDING = คืนเข้าคิว ยังไม่ถือว่ามีคนจัดการ
          handled_by: nextStatus === "PENDING" ? null : admin.id,
          handled_at: nextStatus === "PENDING" ? null : new Date(),
        },
        select: {
          ...ADMIN_REPORT_SELECT,
          user: { select: { id: true, name: true, email: true, status: true } },
          tryOnLog: REPORTED_LOG_SELECT,
        },
      });
    });

    return res.json({ report: await withSignedImage(await withTryOnImage(updated)) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Failed to update AI report" });
  }
};
