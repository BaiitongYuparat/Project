import { describe, it, expect, vi, beforeEach } from "vitest";
import { BrandMemberRole, BrandStatus } from "@prisma/client";

import { prisma } from "../../lib/prisma";
import {
  assertCanManageMember,
  getBrandAccess,
  BrandAccessError,
} from "../../src/services/brandAccessService";

const findBrand = prisma.brand.findUnique as unknown as ReturnType<typeof vi.fn>;

const expectAccessError = (fn: () => unknown, status: number) => {
  try {
    fn();
    throw new Error("ควรโยน BrandAccessError");
  } catch (e) {
    expect(e).toBeInstanceOf(BrandAccessError);
    expect((e as BrandAccessError).statusCode).toBe(status);
  }
};

describe("assertCanManageMember — กติกาจัดการสมาชิกร้าน", () => {
  it("OWNER จัดการ ADMIN ได้", () => {
    expect(() => assertCanManageMember(BrandMemberRole.OWNER, BrandMemberRole.ADMIN)).not.toThrow();
  });

  it("OWNER จัดการ OWNER ได้", () => {
    expect(() => assertCanManageMember(BrandMemberRole.OWNER, BrandMemberRole.OWNER)).not.toThrow();
  });

  it("ADMIN ห้ามจัดการ (เพิ่ม/ลบ/แก้ role) ADMIN → 403 (ดูได้อย่างเดียว)", () => {
    expectAccessError(() => assertCanManageMember(BrandMemberRole.ADMIN, BrandMemberRole.ADMIN), 403);
  });

  it("ADMIN ห้ามจัดการ (ลบ/แก้ role) OWNER → 403", () => {
    expectAccessError(() => assertCanManageMember(BrandMemberRole.ADMIN, BrandMemberRole.OWNER), 403);
  });

  it("ไม่ใช่สมาชิกร้าน (role = undefined) → 403", () => {
    expectAccessError(() => assertCanManageMember(undefined, BrandMemberRole.ADMIN), 403);
  });
});

describe("getBrandAccess — ตรวจสิทธิ์เข้าร้าน", () => {
  const approvedBrand = {
    id: "b1",
    brand_name: "Shop A",
    slug: "shop-a",
    status: BrandStatus.APPROVED,
    members: [{ role: BrandMemberRole.OWNER }],
  };

  beforeEach(() => findBrand.mockReset());

  it("สมาชิกของร้านที่อนุมัติแล้ว → ได้ข้อมูลร้านและ role", async () => {
    findBrand.mockResolvedValue(approvedBrand);
    await expect(getBrandAccess("shop-a", "admin-1")).resolves.toEqual({
      brand: { id: "b1", brand_name: "Shop A", slug: "shop-a", status: BrandStatus.APPROVED },
      role: BrandMemberRole.OWNER,
    });
  });

  it("ไม่พบร้าน → 404", async () => {
    findBrand.mockResolvedValue(null);
    await expect(getBrandAccess("nope", "admin-1")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("ไม่ใช่สมาชิกร้าน → 403", async () => {
    findBrand.mockResolvedValue({ ...approvedBrand, members: [] });
    await expect(getBrandAccess("shop-a", "admin-2")).rejects.toMatchObject({ statusCode: 403 });
  });

  it("ร้านยังไม่อนุมัติ → 403 พร้อมแนบสถานะ", async () => {
    findBrand.mockResolvedValue({ ...approvedBrand, status: BrandStatus.PENDING });
    await expect(getBrandAccess("shop-a", "admin-1")).rejects.toMatchObject({
      statusCode: 403,
      details: { status: BrandStatus.PENDING },
    });
  });
});
