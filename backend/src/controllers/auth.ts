import { prisma } from "../../lib/prisma";
import { Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import { signToken, signAppealToken, APPEAL_TOKEN_TTL_MS } from "../../lib/jwt";

const googleClient = new OAuth2Client();

const allowedAudiences = [
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_ID_APP,
].filter(Boolean) as string[];

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// ข้อมูลคำร้องล่าสุดของ user (ใช้แสดงแจ้งเตือนบนหน้า login เมื่อบัญชีถูกระงับ)
const getLatestAppeal = async (userId: string) => {
  const appeal = await prisma.appeal.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      status: true,
      admin_note: true,
      created_at: true,
      decided_at: true,
    },
  });
  return appeal;
};

// ข้อมูล shopper (ไม่รวมบทบาทผู้ดูแล — admin ถูกแยกไปตาราง Admin และ login ที่ /admin-auth แล้ว)
const getSafeUser = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      status: true,
      gender: true,
    },
  });

  if (!user) return null;

  return user;
};

export const logingoogle = async (req: Request, res: Response) => {
  const { idToken } = req.body;


  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: allowedAudiences,
    });

    const payload = ticket.getPayload();


    if (!payload?.email || !payload.email_verified) {
      return res.status(401).json({ message: "Email not verified" });
    }

    const { sub: googleId, email, name } = payload;

    // หาผู้ใช้ แล้วสร้างใหม่หรือเชื่อมบัญชีตามกรณี
    try {
      // ยึด googleId เป็นหลัก ไม่เจอจึงค่อยหาด้วย email
      let user =
        (await prisma.user.findUnique({ where: { googleId } })) ??
        (await prisma.user.findUnique({ where: { email } }));
      let isNewUser = false;

      // อีเมลตรงแต่บัญชีผูกกับ Google ของคนอื่นอยู่ → ห้ามพาเข้าบัญชีนั้น
      if (user?.googleId && user.googleId !== googleId) {
        return res.status(409).json({
          message: "อีเมลนี้ผูกกับบัญชีอื่นอยู่ กรุณาติดต่อผู้ดูแลระบบ",
          code: "EMAIL_LINKED_TO_OTHER_ACCOUNT",
        });
      }

      if (!user) {
        // สมัครครั้งแรก
        user = await prisma.user.create({
          data: { email, googleId, name: name ?? null },
        });
        isNewUser = true;
      } else if (!user.googleId) {
        // มีบัญชีอีเมลอยู่แล้ว ให้เชื่อม Google เข้าไป
        user = await prisma.user.update({
          where: { id: user.id },
          data: { googleId },
        });
      }

      if (user.status === "suspended") {
        // ออก appeal_token อายุสั้น (ใช้ยื่น/ดูคำร้องได้เท่านั้น) พร้อมสถานะคำร้องล่าสุด
        const latestAppeal = await getLatestAppeal(user.id);
        const appealToken = signAppealToken(user.id);

        res.cookie("appeal_token", appealToken, {
          ...cookieOptions,
          maxAge: APPEAL_TOKEN_TTL_MS,
        });

        return res.status(403).json({
          message: "Account suspended",
          code: "USER_SUSPENDED",
          appeal: latestAppeal,
          // สำหรับแอปมือถือที่เก็บ cookie ไม่ได้
          ...(req.body.platform === "mobile" ? { appealToken } : {}),
        });
      }
      if (user.status !== "active") {
        return res.status(403).json({ message: "Account is not active" });
      }

      const token = signToken(user.id);
      const safeUser = await getSafeUser(user.id);
      if (!safeUser) {
        return res.status(404).json({
          message: "User not found",
        })
      }

      //ถ้าเป็น mobile ให้เก็บ token
      if (req.body.platform === "mobile") {
        return res.json({ token, user: safeUser, isNewUser });
      }

      // เว็บ: ตั้ง httpOnly cookie ไม่ส่ง token ใน body
      res.cookie("token", token, { ...cookieOptions, maxAge: COOKIE_MAX_AGE_MS });

      return res.json({ user: safeUser, isNewUser });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: "Internal server error" });
    }

  } catch (error) {
    console.error(error);
    res.status(401).json({ error: "Google authentication failed" });
  }
};


export const getCurrentUser = async (
  req: Request,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Not authenticated",
      });
    }

    const user = await getSafeUser(req.user.id);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.json({ user });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const logoutUser = async (req: Request, res: Response) => {

  res.clearCookie("token", cookieOptions);

  return res.status(200).json({
    message: "Logout success"
  });
}

export const devLogin = async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === "production") {
    return res.status(404).json({ message: "Not found" });
  }

  const { email } = req.body;

  try {
    let user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      user = await prisma.user.create({ data: { email, name: "Dev User" } });
    }

    const token = signToken(user.id);
    return res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Internal server error" });
  }
};