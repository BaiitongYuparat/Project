import type { DeepMockProxy } from "vitest-mock-extended";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { signToken, signAdminToken, signAppealToken } from "../../lib/jwt";

// prisma ที่ถูก mock ไว้ใน tests/setup.ts
export const db = prisma as unknown as DeepMockProxy<PrismaClient>;

export const now = new Date("2026-01-01T00:00:00.000Z");

// ---------- ข้อมูลตัวอย่าง ----------
export const shopper = { id: "user-1", email: "shopper@test.com", name: "Shopper", status: "active" };
export const superAdmin = { id: "admin-super", email: "super@test.com", name: "Super", status: "active", role: "SUPER_ADMIN" };
export const shopAdmin = { id: "admin-shop", email: "shop@test.com", name: "Shop", status: "active", role: "SHOP_ADMIN" };

export const approvedBrand = (role: "OWNER" | "ADMIN" = "OWNER", over: Record<string, unknown> = {}) => ({
  id: "brand-1",
  brand_name: "Shop A",
  slug: "shop-a",
  status: "APPROVED",
  members: [{ role }],
  ...over,
});

// ---------- ล็อกอิน (คืน header พร้อมตั้ง mock ให้ middleware หา user/admin เจอ) ----------
export const asShopper = (user: Record<string, unknown> = shopper) => {
  db.user.findUnique.mockResolvedValue(user as any);
  // ค่าเริ่มต้น: ยินยอมแล้ว — เทสต์ที่ต้องการ "ยังไม่ยินยอม" ให้ mock ทับหลังเรียก
  db.userConsent.findUnique.mockResolvedValue({ granted: true } as any);
  return { Authorization: `Bearer ${signToken(user.id as string)}` };
};

export const asSuperAdmin = () => {
  db.admin.findUnique.mockResolvedValue(superAdmin as any);
  return { Authorization: `Bearer ${signAdminToken(superAdmin.id)}` };
};

export const asShopAdmin = (admin: Record<string, unknown> = shopAdmin) => {
  db.admin.findUnique.mockResolvedValue(admin as any);
  return { Authorization: `Bearer ${signAdminToken(admin.id as string)}` };
};

/** ล็อกอินเป็นผู้ดูแลร้าน + ให้ requireBrandAccess ผ่าน ด้วย role ที่กำหนด */
export const asBrandMember = (role: "OWNER" | "ADMIN" = "OWNER", brandOver: Record<string, unknown> = {}) => {
  const headers = asShopAdmin();
  db.brand.findUnique.mockResolvedValueOnce(approvedBrand(role, brandOver) as any);
  return headers;
};

export const appealCookie = (userId = shopper.id) => `appeal_token=${signAppealToken(userId)}`;

// รูป PNG 1x1 สำหรับเทสต์อัปโหลด
export const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
