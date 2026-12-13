import { Request, Response } from "express"
import { prisma } from "../../lib/prisma"
import { purgeUser } from "../services/userDeletionService"
import { cookieOptions } from "./auth"
import { MAX_DAILY_LIMIT } from "../services/tryon/config"

// เรียกผ่าน /admin (adminRoutes) — Super Admin เท่านั้น
// แสดง user ทุกคนในตาราง User (บัญชี admin/เจ้าของร้านอยู่ตาราง Admin แยกอยู่แล้ว จึงไม่ต้องกรอง)
export const getUsers = async (req: Request, res: Response) => {
    try {
        const users = await prisma.user.findMany();
        res.json(users)
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch users' })
    }
}

export const getUsersId = async (req: Request, res: Response) => {
    const id = req.user!.id as string
    try {
        const user = await prisma.user.findUnique({
            where: {
                id: id
            }
        })
        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }
        res.json(user)
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch user' })
    }
};


// เรียกผ่าน /admin (adminRoutes) — ลบบัญชี shopper พร้อมข้อมูลและรูปใน S3 ทั้งหมด (เหมือนผู้ใช้ลบเอง)
export const deleteUser = async (req: Request, res: Response) => {
  try {
    const targetId = req.params.id as string | undefined;

    if (!targetId) {
      return res.status(400).json({ error: "User id is required" });
    }

    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) {
      return res.status(404).json({ error: "User not found" });
    }

    await purgeUser(targetId);

    res.json({ message: "User deleted successfully" });
  } catch (error: any) {
    console.error(error);
    
    if (error.code === "P2003" || error.code === "P2010") {
      return res.status(409).json({
        error: "Cannot delete user with related data",
      });
    }
    res.status(500).json({ error: "Failed to delete user" });
  }
};

// DELETE /user — shopper ลบบัญชีของตัวเอง (id จาก token เท่านั้น) พร้อมข้อมูลทั้งหมด
export const deleteMe = async (req: Request, res: Response) => {
  const id = req.user!.id as string
  try {
    const user = await prisma.user.findUnique({ where: { id } })
    if (!user) {
      return res.status(404).json({ error: "User not found" })
    }
    await purgeUser(id)
    res.clearCookie("token", cookieOptions)
    res.json({ message: "Account deleted successfully" })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: "Failed to delete account" })
  }
}

export const updateUser = async (req: Request, res: Response) => {
    const id = req.user!.id as string
    // ไม่รับ email — อีเมลต้องมาจาก Google ที่ยืนยันแล้วเท่านั้น (กันตั้งเป็นอีเมลของคนอื่น)
    const { name, gender } = req.body;
    try {
        
        if (gender !== undefined && !["MALE", "FEMALE"].includes(gender)) {
            return res.status(400).json({ error: "Invalid gender, must be MALE or FEMALE" });
        }
        const user = await prisma.user.update({
            where: { id: id },
            data: {
                name,
                gender,
            }
        })
        return res.json(user);
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to update user" });
    }
}

export const createUser = async (req: Request, res: Response) => {
    const { name, email, gender, } = req.body;
    try {
       
        if (gender !== undefined && !["MALE", "FEMALE"].includes(gender)) {
            return res.status(400).json({ error: "Invalid gender, must be MALE or FEMALE" });
        }
        const user = await prisma.user.create({
            data: {
                email,
                gender,
                name,
            }
        })
        return res.status(201).json(user);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to create user" });
    }
}

// เรียกผ่าน /admin (adminRoutes) — ระงับ/ปลดระงับบัญชี shopper
export const updateUserStatus = async (req: Request, res: Response) => {
  try {
    const  id  = req.params.id as string;
    const { status } = req.body as { status?: string };

    if (status !== "active" && status !== "suspended") {
      return res.status(400).json({ error: "Invalid status" });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: "User not found" });

    const user = await prisma.user.update({ where: { id }, data: { status } });
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to update user status" });
  }
};

// เรียกผ่าน /admin — ตั้งโควตา gen รูปรายบัญชี
// body: { unlimited?: boolean, daily_limit_override?: number | null }  (null = ใช้ค่ากลาง)
export const updateUserTryOnQuota = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { unlimited, daily_limit_override } = req.body as {
      unlimited?: unknown;
      daily_limit_override?: unknown;
    };

    const data: { tryon_unlimited?: boolean; daily_limit_override?: number | null } = {};
    if (unlimited !== undefined) {
      if (typeof unlimited !== "boolean") return res.status(400).json({ error: "Invalid unlimited" });
      data.tryon_unlimited = unlimited;
    }
    if (daily_limit_override !== undefined) {
      if (
        daily_limit_override !== null &&
        !(typeof daily_limit_override === "number" &&
          Number.isInteger(daily_limit_override) &&
          daily_limit_override >= 0 &&
          daily_limit_override <= MAX_DAILY_LIMIT)
      ) {
        return res.status(400).json({ error: `daily_limit_override ต้องเป็นจำนวนเต็ม 0–${MAX_DAILY_LIMIT} หรือ null` });
      }
      data.daily_limit_override = daily_limit_override;
    }
    if (Object.keys(data).length === 0) return res.status(400).json({ error: "Nothing to update" });

    const target = await prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!target) return res.status(404).json({ error: "User not found" });

    const user = await prisma.user.update({ where: { id }, data });
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to update try-on quota" });
  }
};
