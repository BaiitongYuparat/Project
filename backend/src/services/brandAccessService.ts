import { prisma } from "../../lib/prisma";
import { BrandMemberRole, BrandStatus } from "@prisma/client";

// กำหนด Error สำหรับส่งสถานะกลับไปให้ Controller
export class BrandAccessError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: object
  ) {
    super(message);
    this.name = "BrandAccessError";
  }
}

//---------------------BrandMember permission (enforce ใน service layer ตาม PROJECT.md)---------------------

/**
 * ตรวจสิทธิ์การจัดการสมาชิกของร้าน (add / remove / แก้ role):
 * - เฉพาะ OWNER เท่านั้น — ADMIN ดูรายชื่อได้อย่างเดียว
 */
export const assertCanManageMember = (
  currentRole: BrandMemberRole | undefined,
  _targetRole: BrandMemberRole
): void => {
  if (currentRole !== BrandMemberRole.OWNER) {
    throw new BrandAccessError(
      403,
      "Only the brand OWNER is allowed to manage members"
    );
  }
};

export const getBrandAccess = async (
  slug: string,
  adminId: string
) => {
  const brand = await prisma.brand.findUnique({
    where: { slug },
    select: {
      id: true,
      brand_name: true,
      slug: true,
      status: true,
      members: {
        where: {
          admin_id: adminId,
          role: {
            in: [BrandMemberRole.OWNER, BrandMemberRole.ADMIN],
          },
        },
        select: {
          role: true,
        },
        take: 1,
      },
    },
  });

  if (!brand) {
    throw new BrandAccessError(404, "Brand not found");
  }

  // ต้องเป็นสมาชิก OWNER หรือ ADMIN เท่านั้น
  if (brand.members.length === 0) {
    throw new BrandAccessError(403, "You are not a member of this brand");
  }

  if (!brand.slug) {
    throw new BrandAccessError(400, "Brand slug is missing");
  }

  if (brand.status !== BrandStatus.APPROVED) {
    throw new BrandAccessError(403, "Brand is not approved", {
      status: brand.status,
    });
  }

  return {
    brand: {
      id: brand.id,
      brand_name: brand.brand_name,
      slug: brand.slug,
      status: brand.status,
    },
    role: brand.members[0].role,
  };
};