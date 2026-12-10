import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

import { prisma } from "../../lib/prisma";
import { signAdminToken } from "../../lib/jwt";
import { adminAuthMiddleware } from "../../src/middlewares/adminAuth";
import { requireBrandAccess } from "../../src/middlewares/brandAccess";
import { invalidateAdminAccess, invalidateBrandAccess } from "../../src/utils/accessCache";

const findAdmin = prisma.admin.findUnique as unknown as ReturnType<typeof vi.fn>;
const findBrand = prisma.brand.findUnique as unknown as ReturnType<typeof vi.fn>;

const app = express();
app.all("/brands/:slug/dashboard", adminAuthMiddleware, requireBrandAccess, (req, res) => res.json(req.brand));

const shopAdmin = { id: "a2", email: "a2@test.com", name: "A2", status: "active", role: "SHOP_ADMIN" };
const brand = {
  id: "b1",
  brand_name: "Shop A",
  slug: "shop-a",
  status: "APPROVED",
  members: [{ role: "ADMIN" }],
};
const auth = (id = "a2") => ({ Authorization: `Bearer ${signAdminToken(id)}` });

beforeEach(() => {
  findAdmin.mockReset();
  findBrand.mockReset();
  invalidateAdminAccess();
  invalidateBrandAccess();
});

describe("requireBrandAccess (Shop Dashboard)", () => {
  it("สมาชิกร้าน → 200 และแนบ brand + role", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    findBrand.mockResolvedValue(brand);
    const res = await request(app).get("/brands/shop-a/dashboard").set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ slug: "shop-a", role: "ADMIN" });
  });

  it("Super Admin เข้า Shop Dashboard ไม่ได้ → 403", async () => {
    findAdmin.mockResolvedValue({ ...shopAdmin, id: "a1", role: "SUPER_ADMIN" });
    const res = await request(app).get("/brands/shop-a/dashboard").set(auth("a1"));
    expect(res.status).toBe(403);
    expect(findBrand).not.toHaveBeenCalled();
  });

  it("ไม่ใช่สมาชิกร้าน → 403", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    findBrand.mockResolvedValue({ ...brand, members: [] });
    const res = await request(app).get("/brands/shop-a/dashboard").set(auth());
    expect(res.status).toBe(403);
  });

  it("ร้านไม่มีอยู่ → 404", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    findBrand.mockResolvedValue(null);
    const res = await request(app).get("/brands/nope/dashboard").set(auth());
    expect(res.status).toBe(404);
  });

  it("ร้านรออนุมัติ → 403 พร้อม status", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    findBrand.mockResolvedValue({ ...brand, status: "PENDING" });
    const res = await request(app).get("/brands/shop-a/dashboard").set(auth());
    expect(res.status).toBe(403);
    expect(res.body.status).toBe("PENDING");
  });

  it("GET ใช้ cache สิทธิ์ แต่ mutation (POST) ต้อง query DB สดเสมอ", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    findBrand.mockResolvedValue(brand);
    await request(app).get("/brands/shop-a/dashboard").set(auth());
    await request(app).get("/brands/shop-a/dashboard").set(auth());
    expect(findBrand).toHaveBeenCalledTimes(1);

    // ถูกถอดออกจากร้านแล้ว — POST ต้องเห็นทันที ไม่ใช้ cache เดิม
    findBrand.mockResolvedValue({ ...brand, members: [] });
    const res = await request(app).post("/brands/shop-a/dashboard").set(auth());
    expect(res.status).toBe(403);
  });
});
