import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";

import { prisma } from "../../lib/prisma";
import { signToken, signAdminToken } from "../../lib/jwt";
import { authMiddleware } from "../../src/middlewares/auth";
import { adminAuthMiddleware } from "../../src/middlewares/adminAuth";
import { requireSuperAdmin } from "../../src/middlewares/requireSuperAdmin";
import { invalidateAdminAccess } from "../../src/utils/accessCache";

const findUser = prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>;
const findAdmin = prisma.admin.findUnique as unknown as ReturnType<typeof vi.fn>;

// แอปจำลองที่ใช้ middleware จริง แต่ endpoint ปลายทางแค่คืนข้อมูลที่แนบมา
const app = express();
app.use(cookieParser());
app.get("/me", authMiddleware, (req, res) => res.json(req.user));
app.get("/admin/me", adminAuthMiddleware, (req, res) => res.json(req.admin));
app.post("/admin/super", adminAuthMiddleware, requireSuperAdmin, (_req, res) => res.json({ ok: true }));

const activeUser = { id: "u1", email: "u1@test.com", name: "U1", status: "active" };
const superAdmin = { id: "a1", email: "a1@test.com", name: "A1", status: "active", role: "SUPER_ADMIN" };
const shopAdmin = { id: "a2", email: "a2@test.com", name: "A2", status: "active", role: "SHOP_ADMIN" };

beforeEach(() => {
  findUser.mockReset();
  findAdmin.mockReset();
  invalidateAdminAccess(); // ล้าง cache ระหว่างเทสต์
});

describe("authMiddleware (shopper)", () => {
  it("ไม่มี token → 401", async () => {
    const res = await request(app).get("/me");
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Missing authentication token");
  });

  it("Bearer token ถูกต้อง → 200 และแนบ user", async () => {
    findUser.mockResolvedValue(activeUser);
    const res = await request(app).get("/me").set("Authorization", `Bearer ${signToken("u1")}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(activeUser);
  });

  it("อ่าน token จาก cookie ได้", async () => {
    findUser.mockResolvedValue(activeUser);
    const res = await request(app).get("/me").set("Cookie", `token=${signToken("u1")}`);
    expect(res.status).toBe(200);
  });

  it("token ปลอม → 401 Invalid token", async () => {
    const res = await request(app).get("/me").set("Authorization", "Bearer not-a-jwt");
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Invalid token");
  });

  it("token หมดอายุ → 401 Token expired", async () => {
    const expired = jwt.sign({ userId: "u1", exp: Math.floor(Date.now() / 1000) - 10 }, "test-secret");
    const res = await request(app).get("/me").set("Authorization", `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Token expired");
  });

  it("user ถูกลบไปแล้ว → 401", async () => {
    findUser.mockResolvedValue(null);
    const res = await request(app).get("/me").set("Authorization", `Bearer ${signToken("u1")}`);
    expect(res.status).toBe(401);
  });

  it("user ถูกระงับ → 403", async () => {
    findUser.mockResolvedValue({ ...activeUser, status: "suspended" });
    const res = await request(app).get("/me").set("Authorization", `Bearer ${signToken("u1")}`);
    expect(res.status).toBe(403);
  });

  it("เอา admin token มาใช้ฝั่ง shopper ไม่ได้", async () => {
    const res = await request(app).get("/me").set("Authorization", `Bearer ${signAdminToken("a1")}`);
    expect(res.status).toBe(401);
  });
});

describe("adminAuthMiddleware + requireSuperAdmin", () => {
  it("เอา user token มาใช้ฝั่ง admin ไม่ได้ → 401", async () => {
    const res = await request(app).get("/admin/me").set("Authorization", `Bearer ${signToken("u1")}`);
    expect(res.status).toBe(401);
  });

  it("admin token ถูกต้อง → 200", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    const res = await request(app).get("/admin/me").set("Cookie", `admin_token=${signAdminToken("a2")}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe("SHOP_ADMIN");
  });

  it("GET ซ้ำใช้ cache — query DB ครั้งเดียว", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    const token = signAdminToken("a2");
    await request(app).get("/admin/me").set("Authorization", `Bearer ${token}`);
    await request(app).get("/admin/me").set("Authorization", `Bearer ${token}`);
    expect(findAdmin).toHaveBeenCalledTimes(1);
  });

  it("admin ถูกระงับ → 403", async () => {
    findAdmin.mockResolvedValue({ ...shopAdmin, status: "suspended" });
    const res = await request(app).get("/admin/me").set("Authorization", `Bearer ${signAdminToken("a2")}`);
    expect(res.status).toBe(403);
  });

  it("SUPER_ADMIN เข้า endpoint super admin ได้", async () => {
    findAdmin.mockResolvedValue(superAdmin);
    const res = await request(app).post("/admin/super").set("Authorization", `Bearer ${signAdminToken("a1")}`);
    expect(res.status).toBe(200);
  });

  it("SHOP_ADMIN เข้า endpoint super admin ไม่ได้ → 403", async () => {
    findAdmin.mockResolvedValue(shopAdmin);
    const res = await request(app).post("/admin/super").set("Authorization", `Bearer ${signAdminToken("a2")}`);
    expect(res.status).toBe(403);
  });
});
