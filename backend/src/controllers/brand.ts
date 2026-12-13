import { prisma } from "../../lib/prisma";
import { Request, Response } from "express";
import { BrandMemberRole, Prisma } from "@prisma/client";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "../middlewares/upload";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getImageUrl } from "../utils/s3Utils";
import {
  assertCanManageMember,
  BrandAccessError,
  getBrandAccess,
} from "../services/brandAccessService";
import { sendBrandApprovedEmail } from "../services/emailService";
import { raiseAlert } from "../services/alertService";
import { invalidateBrandAccess } from "../utils/accessCache";
import { withDbRetry } from "../utils/dbRetry";
//สร้าง slug ไว้เป็น url ที่ไม่ซ้ำกัน
const generateSlug = (brandName: string) => {
  return brandName
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\wก-๙-]/g, "");
};

// อ่าน slug จาก path param (กัน type string | string[] ของ express 5)
const slugParam = (req: Request): string | undefined => {
  const value = req.params.slug;
  return typeof value === "string" ? value : undefined;
};

//ตรวจสอบว่าเป็น URL ที่ถูกต้องหรือไม่
// ลิงก์ social ต้องเป็น https/http และโดเมนต้องตรงกับแพลตฟอร์ม (กันใส่เว็บอื่นในช่อง Facebook/Instagram)
const SOCIAL_HOSTS = {
  facebook_url: ["facebook.com", "fb.com", "fb.me"],
  instagram_url: ["instagram.com"],
} as const;

const isSocialUrlFor = (field: keyof typeof SOCIAL_HOSTS, value: string) => {
  try {
    const u = new URL(value);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return SOCIAL_HOSTS[field].some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
};

const isValidUrl = (value: string) => {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
};

// ลบไฟล์ใน S3 กรณีสมัครไม่สำเร็จ (กันไฟล์ค้าง)
const deleteS3File = (key: string | null) => {
  if (!key) return;
  s3.send(
    new DeleteObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET_NAME!,
      Key: key,
    })
  ).catch((e) => console.error("cleanup s3 failed:", e));
};

export const getBrands = async (req: Request, res: Response) => {
  try {
    const brands = await prisma.brand.findMany({
      select: {
        id: true,
        brand_name: true,
        owner_name: true,
        email: true,
        store_url: true,
        status: true,
        created_at: true,
      },
      orderBy: { brand_name: "asc" },
    });
    res.status(200).json(brands);
  } catch (error) {
    console.error("getBrands error:", error);
    res.status(500).json({ error: "Failed to fetch brands" });
  }
};

// GET /shops (public) — ร้านที่อนุมัติแล้วและมีสินค้าแสดงหน้าร้าน สำหรับตัวกรองร้านค้าฝั่งลูกค้า
// ไม่ส่งข้อมูลติดต่อเจ้าของร้าน (email / owner_name) ออกไป — ต่างจาก /admin/brands
export const getPublicShops = async (_req: Request, res: Response) => {
  try {
    const brands = await withDbRetry(() =>
      prisma.brand.findMany({
        where: {
          status: "APPROVED",
          products: {
            some: {
              is_active: true,
              images: { some: { quality_status: "PASSED" } },
            },
          },
        },
        select: { id: true, brand_name: true, slug: true, logo_key: true },
        orderBy: { brand_name: "asc" },
      })
    );

    const shops = await Promise.all(
      brands.map(async ({ logo_key, ...brand }) => ({
        ...brand,
        logo_url: logo_key ? await getImageUrl(logo_key).catch(() => null) : null,
      }))
    );

    res.status(200).json(shops);
  } catch (error) {
    console.error("getPublicShops error:", error);
    res.status(500).json({ error: "Failed to fetch shops" });
  }
};

export const registerBrand = async (req: Request, res: Response) => {
  const { brand_name, owner_name, email, phone_number, store_url, ebiz_reg_no } = req.body;

  const file = req.file as Express.MulterS3.File | undefined;
  const ebizKey = file?.key ?? null;

  try {
    if (!brand_name?.trim() || !owner_name?.trim() || !email?.trim() || !store_url?.trim()) {
      deleteS3File(ebizKey);
      return res.status(400).json({
        error: "กรุณากรอก brand_name, owner_name, email และ store_url",
      });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      deleteS3File(ebizKey);
      return res.status(400).json({ error: "รูปแบบอีเมลไม่ถูกต้อง" });
    }
    if (!isValidUrl(store_url.trim())) {
      deleteS3File(ebizKey);
      return res.status(400).json({ error: "store_url ต้องขึ้นต้นด้วย http:// หรือ https://" });
    }
    if (!ebizKey) {
      return res.status(400).json({ error: "กรุณาแนบไฟล์ทะเบียนพาณิชย์อิเล็กทรอนิกส์" });
    }

    const slug = generateSlug(brand_name);
    // ตรวจสอบว่า slug ที่สร้างไม่เป็นค่าว่าง
    if (!slug) {
      deleteS3File(ebizKey);
      return res.status(400).json({
        error: "ไม่สามารถสร้าง slug จากชื่อร้านได้ กรุณาเปลี่ยนชื่อร้าน",
      });
    }

    // ตรวจสอบ slug ซ้ำ
    const existingSlug = await prisma.brand.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (existingSlug) {
      deleteS3File(ebizKey);
      return res.status(409).json({
        error: "ชื่อ URL ร้านค้านี้ถูกใช้งานแล้ว กรุณาเปลี่ยนชื่อร้าน",
        field: "slug",
      });
    }

    const newBrand = await prisma.brand.create({
      data: {
        brand_name: brand_name.trim(),
        slug,
        owner_name: owner_name.trim(),
        email: email.trim().toLowerCase(),
        phone_number: phone_number?.trim() || null,
        store_url: store_url.trim(),
        ebiz_registration: ebizKey,
        ebiz_reg_no: ebiz_reg_no?.trim() || null,
        status: "PENDING",
      },
      select: { id: true, brand_name: true, status: true, created_at: true, slug: true },
    });

    res.status(201).json(newBrand);
  } catch (error) {
    deleteS3File(ebizKey);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({
        error: "ข้อมูลนี้ถูกใช้สมัครแล้ว",
        fields: (error.meta?.target as string[]) ?? [],
      });
    }
    console.error("registerBrand error:", error);
    res.status(500).json({ error: "Failed to register brand" });
  }
};

export const deleteBrand = async (req: Request, res: Response) => {
  const id = req.params.id as string

  try {
    const brand = await prisma.brand.findUnique({
      where: { id },
      select: { id: true, ebiz_registration: true, slug: true },
    });

    if (!brand) {
      return res.status(404).json({ error: "Brand not found" });
    }
    // ลบแถวใน DB ก่อน 
    await prisma.brand.delete({ where: { id } });
    //ลบไฟล์ใน S3
    deleteS3File(brand.ebiz_registration);

    // สิทธิ์เข้าร้านหมดไปพร้อมร้าน — ล้าง cache ทันที
    invalidateBrandAccess({ slug: brand.slug });

    res.status(200).json({ message: "Deleted brand successfully" });
  } catch (error) {
    console.error("deleteBrand error:", error);
    res.status(500).json({ error: "Failed to delete brand" });
  }
};

export const getBrandById = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  try {
    const brand = await prisma.brand.findUnique({
      where: { id },
      select: {
        id: true,
        brand_name: true,
        owner_name: true,
        email: true,
        phone_number: true,
        store_url: true,
        ebiz_reg_no: true,
        ebiz_registration: true,
        status: true,
        created_at: true,
      },
    });

    if (!brand) return res.status(404).json({ error: "Brand not found" });

    const { ebiz_registration, ...rest } = brand;
    const ebiz_file_url = ebiz_registration
      ? await getSignedUrl(
        s3,
        new GetObjectCommand({
          Bucket: process.env.AWS_S3_BUCKET_NAME!,
          Key: ebiz_registration,
        }),
        { expiresIn: 300 } // 5 นาที
      )
      : null;

    res.status(200).json({ ...rest, ebiz_file_url });
  } catch (error) {
    console.error("getBrandById error:", error);
    res.status(500).json({ error: "Failed to fetch brand" });
  }
}

export const updateBrandStatus = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { status } = req.body;

  if (!["PENDING", "APPROVED", "REJECTED"].includes(status)) {
    return res.status(400).json({ error: "Invalid status value" });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const brand = await tx.brand.findUnique({
        where: { id },
        select: { id: true, email: true, owner_name: true, status: true },
      });
      if (!brand) return null;

      const updatedBrand = await tx.brand.update({
        where: { id },
        data: { status },
        select: {
          id: true,
          brand_name: true,
          owner_name: true,
          email: true,
          phone_number: true,
          store_url: true,
          ebiz_reg_no: true,
          status: true,
          slug: true,
          created_at: true,
        },
      });

      let ownerLinked = false;

      if (status === "APPROVED" && brand.email) {
        // สร้าง/หาบัญชี Admin จากอีเมลที่ใช้สมัครร้าน (เจ้าของร้านจะ login ฝั่งผู้ดูแลด้วยอีเมลนี้)
        const admin = await tx.admin.upsert({
          where: { email: brand.email },
          update: {},
          create: {
            email: brand.email,
            name: brand.owner_name,
            role: "SHOP_ADMIN",
          },
        });

        // ผูกเป็น OWNER ของร้าน
        await tx.brandMember.upsert({
          where: {
            brand_id_admin_id: { brand_id: brand.id, admin_id: admin.id },
          },
          update: { role: "OWNER" },
          create: { brand_id: brand.id, admin_id: admin.id, role: "OWNER" },
        });
        ownerLinked = true;
      }

      return { updatedBrand, ownerLinked };
    });

    if (!result) return res.status(404).json({ error: "Brand not found" });

    // สถานะร้านเปลี่ยน (อนุมัติ/ปฏิเสธ) → ล้าง cache สิทธิ์ของร้านนี้ทันที
    if (result.updatedBrand.slug) {
      invalidateBrandAccess({ slug: result.updatedBrand.slug });
    }

    // อนุมัติร้าน → ส่งอีเมลตอบกลับถึงร้าน (best-effort — ล้มเหลวไม่กระทบการอนุมัติ)
    if (status === "APPROVED" && result.updatedBrand.email) {
      await sendBrandApprovedEmail({
        to: result.updatedBrand.email,
        brandName: result.updatedBrand.brand_name,
        ownerName: result.updatedBrand.owner_name,
        loginUrl: `${process.env.ADMIN_APP_URL ?? "http://localhost:5174"}/login`,
      });
    }

    res.status(200).json({
      ...result.updatedBrand,
      owner_linked: result.ownerLinked,
    });
  } catch (error) {
    console.error("updateBrandStatus error:", error);
    res.status(500).json({ error: "Failed to update brand status" });
  }
};


export const checkBrandAccess = async (req: Request, res: Response) => {
  const slugParam = req.params.slug;
  const adminId = req.admin?.id;
  const adminRole = req.admin?.role;

  try {
    // ตรวจการ login (ฝั่งผู้ดูแล)
    if (!adminId || !adminRole) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    //เช็ค type slug ต้องเป็น string
    if (typeof slugParam !== "string") {
      return res.status(400).json({
        error: "Invalid brand slug",
      });
    }

    // เรียกใช้ Service
    const result = await getBrandAccess(
      slugParam,
      adminId,
    );

    return res.status(200).json({
      authorized: true,
      ...result,
    });

  } catch (error) {
    if (error instanceof BrandAccessError) {
      return res.status(error.statusCode).json({
        error: error.message,
        ...error.details,
      });
    }
    console.error("checkBrandAccess error:", error);

    return res.status(500).json({
      error: "Failed to check brand access",
    });
  }
};


export const getAllBrandMembers = async (req: Request, res: Response) => {
  try {
    const members = await prisma.brandMember.findMany({
      select: {
        id: true,
        role: true,
        created_at: true,
        admin: { select: { id: true, name: true, email: true } },
        brand: { select: { id: true, brand_name: true, status: true } },
      },
      orderBy: [{ brand: { brand_name: "asc" } }, { role: "asc" }, { created_at: "asc" }],
    });

    res.status(200).json(
      members.map((m) => ({
        id: m.id,
        role: m.role,
        created_at: m.created_at,
        name: m.admin.name,
        email: m.admin.email,
        brand_id: m.brand.id,
        brand_name: m.brand.brand_name,
        brand_status: m.brand.status
      }))
    );
  } catch (error) {
    console.error("getBrandMembers error:", error);
    res.status(500).json({ error: "Failed to fetch brand members" });
  }
};

//---------------------shop admin-------------------------


// GET: ดึงสมาชิกทั้งหมดของร้าน
export const getBrandMembers = async (
  req: Request,
  res: Response
) => {
  try {
    const brandId = req.brand?.id;

    if (!brandId) {
      return res.status(403).json({
        message: "Brand access required",
      });
    }

    const members = await prisma.brandMember.findMany({
      where: {
        brand_id: brandId,
      },
      select: {
        id: true,
        role: true,
        created_at: true,
        admin: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: [
        { role: "asc" },
        { created_at: "asc" },
      ],
    });

    return res.status(200).json({
      currentRole: req.brand?.role,
      members: members.map((m) => ({
        id: m.id,
        admin_id: m.admin.id,
        name: m.admin.name,
        email: m.admin.email,
        role: m.role,
        created_at: m.created_at,
      })),
    });

  } catch (error) {
    console.error("getBrandMembers error:", error);

    return res.status(500).json({
      message: "Failed to fetch brand members",
    });
  }
};


// POST: เพิ่มสมาชิกเข้าร้าน
export const addBrandMember = async (
  req: Request,
  res: Response
) => {
  try {
    const brandId = req.brand?.id;
    const currentRole = req.brand?.role;
    const { email } = req.body;

    if (!brandId) {
      return res.status(403).json({
        message: "Brand access required",
      });
    }

    // OWNER / ADMIN เพิ่มสมาชิกได้ (สมาชิกใหม่จะถูกสร้างเป็น ADMIN เสมอ)
    try {
      assertCanManageMember(currentRole, BrandMemberRole.ADMIN);
    } catch (error) {
      if (error instanceof BrandAccessError) {
        return res.status(error.statusCode).json({
          message: error.message,
        });
      }

      throw error;
    }

    if (!email || typeof email !== "string") {
      return res.status(400).json({
        message: "Email is required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // สร้าง/หาบัญชี Admin จากอีเมล (เลียนแบบการยอมรับ invite: ผู้ถูกเชิญจะ login ฝั่งผู้ดูแลด้วยอีเมลนี้ได้เลย)
    // ถ้าอีเมลนี้เคย login ฝั่งลูกค้าด้วย Google แล้ว ดึงชื่อจากบัญชีนั้นมาใช้
    const knownUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { name: true },
    });

    let admin = await prisma.admin.upsert({
      where: {
        email: normalizedEmail,
      },
      update: {},
      create: {
        email: normalizedEmail,
        name: knownUser?.name ?? null,
        role: "SHOP_ADMIN",
      },
    });

    // บัญชี admin เดิมที่ยังไม่มีชื่อ → เติมจากบัญชีลูกค้า (ไม่ทับชื่อที่ตั้งไว้แล้ว)
    if (!admin.name && knownUser?.name) {
      admin = await prisma.admin.update({
        where: { id: admin.id },
        data: { name: knownUser.name },
      });
    }

    // ตรวจสอบสมาชิกซ้ำ
    const existingMember = await prisma.brandMember.findUnique({
      where: {
        brand_id_admin_id: {
          brand_id: brandId,
          admin_id: admin.id,
        },
      },
    });

    if (existingMember) {
      return res.status(409).json({
        message: "User is already a member of this brand",
      });
    }

    // เพิ่มเป็น ADMIN
    const member = await prisma.brandMember.create({
      data: {
        brand_id: brandId,
        admin_id: admin.id,
        role: BrandMemberRole.ADMIN,
      },
      select: {
        id: true,
        role: true,
        created_at: true,
        admin: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    // สิทธิ์ของสมาชิกใหม่เปลี่ยน — ล้าง cache ของเขาสำหรับร้านนี้ทันที
    invalidateBrandAccess({ slug: slugParam(req), adminId: admin.id });

    return res.status(201).json({
      message: "Member added successfully",
      member: {
        id: member.id,
        admin_id: member.admin.id,
        name: member.admin.name,
        email: member.admin.email,
        role: member.role,
        created_at: member.created_at,
      },
    });

  } catch (error) {
    console.error("addBrandMember error:", error);

    return res.status(500).json({
      message: "Failed to add member",
    });
  }
};


// DELETE: นำสมาชิกออกจากร้าน
export const removeBrandMember = async (
  req: Request,
  res: Response
) => {
  try {
    const brandId = req.brand?.id;
    const currentRole = req.brand?.role;
    const { memberId } = req.params;

    if (!brandId) {
      return res.status(403).json({
        message: "Brand access required",
      });
    }

    if (!memberId || typeof memberId !== "string") {
      return res.status(400).json({
        message: "Invalid member ID",
      });
    }

    // ค้นหาเฉพาะสมาชิกในร้านนี้
    const targetMember = await prisma.brandMember.findFirst({
      where: {
        id: memberId,
        brand_id: brandId,
      },
      select: {
        id: true,
        role: true,
        admin_id: true,
      },
    });

    if (!targetMember) {
      return res.status(404).json({
        message: "Member not found",
      });
    }

    // ตรวจสิทธิ์จาก service layer: ADMIN ห้ามจัดการ OWNER
    try {
      assertCanManageMember(currentRole, targetMember.role);
    } catch (error) {
      if (error instanceof BrandAccessError) {
        return res.status(error.statusCode).json({
          message: error.message,
        });
      }

      throw error;
    }

    // ป้องกันการลบ OWNER (นำ OWNER ออกให้ใช้การ demote เป็น ADMIN แทน)
    if (targetMember.role === BrandMemberRole.OWNER) {
      return res.status(403).json({
        message: "Cannot remove the brand owner",
      });
    }

    // ลบเฉพาะความสัมพันธ์ BrandMember
    await prisma.brandMember.delete({
      where: {
        id: targetMember.id,
      },
    });

    // สิทธิ์ของสมาชิกที่ถอนเปลี่ยนแล้ว — ล้าง cache ของเขาสำหรับร้านนี้ทันที
    invalidateBrandAccess({ slug: slugParam(req), adminId: targetMember.admin_id });

    return res.status(200).json({
      message: "Member removed successfully",
    });

  } catch (error) {
    console.error("removeBrandMember error:", error);

    return res.status(500).json({
      message: "Failed to remove member",
    });
  }
};


// PATCH: แก้ไข role ของสมาชิก (promote ADMIN -> OWNER / demote OWNER -> ADMIN)
export const updateBrandMemberRole = async (
  req: Request,
  res: Response
) => {
  try {
    const brandId = req.brand?.id;
    const currentRole = req.brand?.role;
    const { memberId } = req.params;
    const { role: newRole } = req.body;

    if (!brandId) {
      return res.status(403).json({
        message: "Brand access required",
      });
    }

    if (!memberId || typeof memberId !== "string") {
      return res.status(400).json({
        message: "Invalid member ID",
      });
    }

    if (
      newRole !== BrandMemberRole.OWNER &&
      newRole !== BrandMemberRole.ADMIN
    ) {
      return res.status(400).json({
        message: "Invalid role. Role must be OWNER or ADMIN",
      });
    }

    // [REQ] ห้ามเปลี่ยน role เป็น OWNER ไม่ว่าผู้เรียกจะมี role ใดก็ตาม
    // การเปลี่ยน OWNER ต้องยื่นคำขอไปยัง Super Admin เท่านั้น (owner-transfer)
    if (newRole === BrandMemberRole.OWNER) {
      return res.status(403).json({
        message:
          "Cannot change role to OWNER. Ownership transfer must be requested via Super Admin",
      });
    }

    // ค้นหาเฉพาะสมาชิกในร้านนี้
    const targetMember = await prisma.brandMember.findFirst({
      where: {
        id: memberId,
        brand_id: brandId,
      },
      select: {
        id: true,
        role: true,
        admin_id: true,
      },
    });

    if (!targetMember) {
      return res.status(404).json({
        message: "Member not found",
      });
    }

    // ตรวจสิทธิ์จาก service layer: ADMIN ห้ามจัดการ OWNER
    try {
      assertCanManageMember(currentRole, targetMember.role);
    } catch (error) {
      if (error instanceof BrandAccessError) {
        return res.status(error.statusCode).json({
          message: error.message,
        });
      }

      throw error;
    }

    if (targetMember.role === newRole) {
      return res.status(400).json({
        message: "Member already has this role",
      });
    }

    // Demote OWNER -> ADMIN: ร้านต้องเหลือ OWNER อย่างน้อย 1 คนเสมอ
    if (targetMember.role === BrandMemberRole.OWNER) {
      const ownerCount = await prisma.brandMember.count({
        where: {
          brand_id: brandId,
          role: BrandMemberRole.OWNER,
        },
      });

      if (ownerCount <= 1) {
        return res.status(400).json({
          message: "Brand must have at least one OWNER",
        });
      }
    }

    const member = await prisma.brandMember.update({
      where: {
        id: targetMember.id,
      },
      data: {
        role: newRole,
      },
      select: {
        id: true,
        role: true,
        created_at: true,
        admin: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    // role ของสมาชิกเปลี่ยน — ล้าง cache สิทธิ์ของเขาสำหรับร้านนี้ทันที
    invalidateBrandAccess({ slug: slugParam(req), adminId: targetMember.admin_id });

    return res.status(200).json({
      message: "Member role updated successfully",
      member: {
        id: member.id,
        admin_id: member.admin.id,
        name: member.admin.name,
        email: member.admin.email,
        role: member.role,
        created_at: member.created_at,
      },
    });

  } catch (error) {
    console.error("updateBrandMemberRole error:", error);

    return res.status(500).json({
      message: "Failed to update member role",
    });
  }
};


//---------------------Store Settings (ข้อมูลร้าน)-------------------------

// ดึงข้อมูลร้านสำหรับ Store Settings (logo_key → signed URL ชื่อ logo_url)
const getBrandSettingsData = async (brandId: string) => {
  const brand = await prisma.brand.findUnique({
    where: { id: brandId },
    select: {
      id: true,
      brand_name: true,
      slug: true,
      email: true,
      phone_number: true,
      store_url: true,
      status: true,
      description: true,
      address: true,
      facebook_url: true,
      instagram_url: true,
      line_id: true,
      logo_key: true,
      created_at: true,
    },
  });

  if (!brand) return null;

  const { logo_key, ...rest } = brand;
  const logo_url = logo_key ? await getImageUrl(logo_key) : null;

  return { ...rest, logo_url };
};

// GET: ข้อมูลร้านสำหรับหน้า Store Settings
export const getBrandSettings = async (req: Request, res: Response) => {
  const brandId = req.brand?.id;

  if (!brandId) {
    return res.status(403).json({
      message: "Brand access required",
    });
  }

  try {
    const brand = await getBrandSettingsData(brandId);

    if (!brand) {
      return res.status(404).json({ message: "Brand not found" });
    }

    return res.status(200).json({ ...brand, currentRole: req.brand?.role });
  } catch (error) {
    console.error("getBrandSettings error:", error);

    return res.status(500).json({
      message: "Failed to fetch brand settings",
    });
  }
};

// PATCH: แก้ข้อมูลร้าน (ชื่อ, เบอร์, ที่อยู่, รายละเอียด, social links, โลโก้)
// store_url แก้ได้เฉพาะ OWNER (มี audit/alert); ล็อกไว้: slug, email และข้อมูลทะเบียน — ห้ามแก้ผ่าน endpoint นี้
export const updateBrandSettings = async (req: Request, res: Response) => {
  const brandId = req.brand?.id;

  if (!brandId) {
    deleteS3File((req.file as Express.MulterS3.File | undefined)?.key ?? null);
    return res.status(403).json({
      message: "Brand access required",
    });
  }

  const file = req.file as Express.MulterS3.File | undefined;
  const newLogoKey = file?.key ?? null;
  const body = req.body ?? {};

  // อ่าน field เป็น string แล้ว trim (ค่าว่าง → null เพื่อเคลียร์ค่า)
  const readTextField = (value: unknown): string | null | undefined => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  };

  const cleanupAndRespond = (status: number, payload: object) => {
    deleteS3File(newLogoKey);
    return res.status(status).json(payload);
  };

  try {
    const data: Prisma.BrandUpdateInput = {};

    const brand_name = readTextField(body.brand_name);
    if (brand_name !== undefined) {
      // เปลี่ยนชื่อร้านได้เฉพาะ OWNER (ADMIN ส่งชื่อเดิมมาได้ แต่ห้ามเปลี่ยน)
      if (req.brand?.role !== BrandMemberRole.OWNER) {
        const existing = await prisma.brand.findUnique({
          where: { id: brandId },
          select: { brand_name: true },
        });
        if (existing?.brand_name !== brand_name) {
          return cleanupAndRespond(403, {
            message: "เฉพาะ OWNER เท่านั้นที่เปลี่ยนชื่อร้านได้",
            field: "brand_name",
          });
        }
      }

      if (!brand_name) {
        return cleanupAndRespond(400, { message: "กรุณากรอกชื่อร้าน", field: "brand_name" });
      }
      data.brand_name = brand_name;
    }

    // field ข้อความทั่วไป (ค่าว่างเคลียร์ได้)
    for (const field of ["phone_number", "address", "description", "line_id"] as const) {
      const value = readTextField(body[field]);
      if (value !== undefined) {
        data[field] = value;
      }
    }

    // facebook / instagram ต้องเป็น http(s) URL เท่านั้น (ถ้ากรอก)
    for (const field of ["facebook_url", "instagram_url"] as const) {
      const value = readTextField(body[field]);
      if (value !== undefined) {
        if (value && !isSocialUrlFor(field, value)) {
          const label = field === "facebook_url" ? "Facebook" : "Instagram";
          return cleanupAndRespond(400, {
            message: `ลิงก์ ${label} ต้องเป็นลิงก์ ${SOCIAL_HOSTS[field][0]}`,
            field,
          });
        }
        data[field] = value;
      }
    }

    // LINE ID: ตัวอักษร/ตัวเลข . _ - @ เท่านั้น ยาวไม่เกิน 50
    if (typeof data.line_id === "string" && !/^@?[A-Za-z0-9._-]{1,50}$/.test(data.line_id)) {
      return cleanupAndRespond(400, {
        message: "LINE ID ใช้ได้เฉพาะ a-z, 0-9, . _ - และยาวไม่เกิน 50 ตัวอักษร",
        field: "line_id",
      });
    }

    // เว็บไซต์ร้าน: เฉพาะ OWNER, ต้องเป็น http(s), เปลี่ยนแล้วบันทึก alert ให้ Super Admin
    const store_url = readTextField(body.store_url);
    let storeUrlChange: { from: string | null; to: string } | null = null;
    if (store_url !== undefined) {
      const existingUrl = await prisma.brand.findUnique({
        where: { id: brandId },
        select: { store_url: true },
      });
      if (existingUrl && existingUrl.store_url !== store_url) {
        if (req.brand?.role !== BrandMemberRole.OWNER) {
          return cleanupAndRespond(403, {
            message: "เฉพาะ OWNER เท่านั้นที่เปลี่ยนเว็บไซต์ร้านได้",
            field: "store_url",
          });
        }
        if (!store_url || !isValidUrl(store_url)) {
          return cleanupAndRespond(400, {
            message: "เว็บไซต์ร้านต้องขึ้นต้นด้วย http:// หรือ https://",
            field: "store_url",
          });
        }
        data.store_url = store_url;
        storeUrlChange = { from: existingUrl.store_url, to: store_url };
      }
    }


    if (!newLogoKey && Object.keys(data).length === 0) {
      return cleanupAndRespond(400, { message: "ไม่มีข้อมูลที่ต้องการแก้ไข" });
    }

    // ตรวจชื่อร้านซ้ำ (ยกเว้นร้านตัวเอง)
    if (brand_name) {
      const duplicate = await prisma.brand.findFirst({
        where: { brand_name, NOT: { id: brandId } },
        select: { id: true },
      });

      if (duplicate) {
        return cleanupAndRespond(409, {
          message: "ชื่อร้านนี้ถูกใช้งานแล้ว กรุณาใช้ชื่ออื่น",
          field: "brand_name",
        });
      }
    }

    const current = await prisma.brand.findUnique({
      where: { id: brandId },
      select: { logo_key: true },
    });

    if (!current) {
      return cleanupAndRespond(404, { message: "Brand not found" });
    }

    if (newLogoKey) {
      data.logo_key = newLogoKey;
    }

    await prisma.brand.update({ where: { id: brandId }, data });

    if (storeUrlChange) {
      const who = req.admin?.email ?? "unknown";
      console.info(`[audit] store_url changed brand=${brandId} by=${who} ${storeUrlChange.from} -> ${storeUrlChange.to}`);
      await raiseAlert({
        type: "BRAND_STORE_URL_CHANGED",
        severity: "INFO",
        title: "ร้านเปลี่ยนเว็บไซต์ร้าน",
        dedupeKey: `BRAND_STORE_URL_CHANGED:${brandId}:${Date.now()}`,
        detail: {
          brand_id: brandId,
          from: storeUrlChange.from,
          to: storeUrlChange.to,
          changed_by: who,
        },
      });
    }

    // อัปโหลดโลโก้ใหม่สำเร็จ → ลบโลโก้เก่าใน S3 (กันไฟล์ค้าง)
    if (newLogoKey && current.logo_key && current.logo_key !== newLogoKey) {
      deleteS3File(current.logo_key);
    }

    const brand = await getBrandSettingsData(brandId);

    return res.status(200).json({
      message: "Store settings updated successfully",
      brand,
    });
  } catch (error) {
    deleteS3File(newLogoKey);

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({
        message: "ข้อมูลนี้ถูกใช้งานแล้ว",
        fields: (error.meta?.target as string[]) ?? [],
      });
    }

    console.error("updateBrandSettings error:", error);

    return res.status(500).json({
      message: "Failed to update store settings",
    });
  }
};