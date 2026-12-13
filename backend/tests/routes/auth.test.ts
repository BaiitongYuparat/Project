import { describe, it, expect } from "vitest";
import request from "supertest";
import { OAuth2Client } from "google-auth-library";
import app from "../../src/app";
import { db, shopper, superAdmin, asShopper, asSuperAdmin, asShopAdmin } from "../helpers";
import { verifyToken, verifyAdminToken } from "../../lib/jwt";

const verifyIdToken = (OAuth2Client.prototype as any).verifyIdToken;
const googlePayload = (over: Record<string, unknown> = {}) =>
  verifyIdToken.mockResolvedValue({
    getPayload: () => ({ sub: "g-1", email: "shopper@test.com", email_verified: true, name: "Shopper", ...over }),
  });

const cookieOf = (res: request.Response, name: string) =>
  ([] as string[]).concat(res.headers["set-cookie"] ?? []).find((c) => c.startsWith(`${name}=`));

describe("POST /auth/google (shopper login)", () => {
  it("Google token ใช้ไม่ได้ → 401", async () => {
    verifyIdToken.mockRejectedValue(new Error("bad token"));
    const res = await request(app).post("/auth/google").send({ idToken: "x" });
    expect(res.status).toBe(401);
  });

  it("อีเมลยังไม่ verify → 401", async () => {
    googlePayload({ email_verified: false });
    const res = await request(app).post("/auth/google").send({ idToken: "x" });
    expect(res.status).toBe(401);
  });

  it("ผู้ใช้ใหม่ → สร้างบัญชี, ตั้ง cookie token, isNewUser = true", async () => {
    googlePayload();
    db.user.create.mockResolvedValue({ ...shopper, googleId: "g-1" } as any);
    db.user.findUnique
      .mockResolvedValueOnce(null) // หาด้วย googleId
      .mockResolvedValueOnce(null) // หาด้วย email
      .mockResolvedValue(shopper as any);

    const res = await request(app).post("/auth/google").send({ idToken: "x" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isNewUser: true, user: { id: shopper.id } });
    expect(res.body.token).toBeUndefined(); // เว็บไม่ส่ง token ใน body
    const cookie = cookieOf(res, "token");
    expect(cookie).toMatch(/HttpOnly/);
    expect(db.user.create).toHaveBeenCalledWith({ data: { email: "shopper@test.com", googleId: "g-1", name: "Shopper" } });
  });

  it("มีบัญชีอีเมลแต่ยังไม่ผูก Google → ผูก googleId ให้", async () => {
    googlePayload();
    db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...shopper, googleId: null } as any);
    db.user.update.mockResolvedValue({ ...shopper, googleId: "g-1" } as any);
    db.user.findUnique.mockResolvedValue(shopper as any);

    const res = await request(app).post("/auth/google").send({ idToken: "x" });
    expect(res.status).toBe(200);
    expect(res.body.isNewUser).toBe(false);
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: shopper.id }, data: { googleId: "g-1" } });
  });

  it("อีเมลตรงกับบัญชีที่ผูก Google ของคนอื่น → 409 ไม่พาเข้าบัญชีนั้น", async () => {
    googlePayload({ sub: "g-victim" });
    db.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...shopper, googleId: "g-attacker" } as any);

    const res = await request(app).post("/auth/google").send({ idToken: "x", platform: "mobile" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("EMAIL_LINKED_TO_OTHER_ACCOUNT");
    expect(res.body.token).toBeUndefined();
    expect(cookieOf(res, "token")).toBeUndefined();
    expect(db.user.update).not.toHaveBeenCalled();
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it("แอปมือถือ → ได้ token ใน body ที่ verify ได้", async () => {
    googlePayload();
    db.user.findUnique.mockResolvedValueOnce({ ...shopper, googleId: "g-1" } as any);
    db.user.findUnique.mockResolvedValue(shopper as any);

    const res = await request(app).post("/auth/google").send({ idToken: "x", platform: "mobile" });
    expect(res.status).toBe(200);
    expect(verifyToken(res.body.token)).toEqual({ userId: shopper.id });
  });

  it("บัญชีถูกระงับ → 403 USER_SUSPENDED + appeal_token cookie + คำร้องล่าสุด", async () => {
    googlePayload();
    db.user.findUnique.mockResolvedValueOnce({ ...shopper, googleId: "g-1", status: "suspended" } as any);
    db.appeal.findFirst.mockResolvedValue({ id: "ap-1", status: "PENDING" } as any);

    const res = await request(app).post("/auth/google").send({ idToken: "x" });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: "USER_SUSPENDED", appeal: { id: "ap-1" } });
    expect(cookieOf(res, "appeal_token")).toBeDefined();
    expect(cookieOf(res, "token")).toBeUndefined();
  });

  it("บัญชีถูกระงับบนมือถือ → ได้ appealToken ใน body", async () => {
    googlePayload();
    db.user.findUnique.mockResolvedValueOnce({ ...shopper, googleId: "g-1", status: "suspended" } as any);
    db.appeal.findFirst.mockResolvedValue(null);
    const res = await request(app).post("/auth/google").send({ idToken: "x", platform: "mobile" });
    expect(res.status).toBe(403);
    expect(typeof res.body.appealToken).toBe("string");
  });

  it("สถานะอื่นที่ไม่ใช่ active → 403", async () => {
    googlePayload();
    db.user.findUnique.mockResolvedValueOnce({ ...shopper, googleId: "g-1", status: "deleted" } as any);
    const res = await request(app).post("/auth/google").send({ idToken: "x" });
    expect(res.status).toBe(403);
  });

  it("DB ล่ม → 500", async () => {
    googlePayload();
    db.user.findUnique.mockRejectedValue(new Error("db down"));
    const res = await request(app).post("/auth/google").send({ idToken: "x" });
    expect(res.status).toBe(500);
  });
});

describe("GET /auth/me, POST /auth/logout, POST /auth/dev-login", () => {
  it("/auth/me ไม่ login → 401", async () => {
    expect((await request(app).get("/auth/me")).status).toBe(401);
  });

  it("/auth/me login แล้ว → ข้อมูล user", async () => {
    const res = await request(app).get("/auth/me").set(asShopper());
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(shopper.id);
  });

  it("/auth/me user หายไประหว่างทาง → 404", async () => {
    const headers = asShopper();
    db.user.findUnique.mockResolvedValueOnce(shopper as any).mockResolvedValueOnce(null);
    const res = await request(app).get("/auth/me").set(headers);
    expect(res.status).toBe(404);
  });

  it("logout → ล้าง cookie token", async () => {
    const res = await request(app).post("/auth/logout");
    expect(res.status).toBe(200);
    expect(cookieOf(res, "token")).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it("dev-login สร้าง user ใหม่ถ้ายังไม่มี", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue({ id: "dev-1", email: "dev@test.com", name: "Dev User" } as any);
    const res = await request(app).post("/auth/dev-login").send({ email: "dev@test.com" });
    expect(res.status).toBe(200);
    expect(verifyToken(res.body.token).userId).toBe("dev-1");
  });

  it("dev-login ปิดใน production → 404", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const res = await request(app).post("/auth/dev-login").send({ email: "dev@test.com" });
      expect(res.status).toBe(404);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });
});

describe("/admin-auth (ผู้ดูแล)", () => {
  const adminRow = { ...superAdmin, googleId: "g-a", brandMembers: [] };

  it("login: ไม่มีบัญชี admin → 403 ADMIN_NOT_FOUND (ห้ามสมัครเอง)", async () => {
    googlePayload({ email: "nobody@test.com" });
    db.admin.findFirst.mockResolvedValue(null);
    const res = await request(app).post("/admin-auth/google").send({ idToken: "x" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ADMIN_NOT_FOUND");
    expect(db.admin.create).not.toHaveBeenCalled();
  });

  it("login: บัญชีถูกระงับ → 403 ADMIN_SUSPENDED", async () => {
    googlePayload();
    db.admin.findFirst.mockResolvedValue({ ...adminRow, status: "suspended" } as any);
    const res = await request(app).post("/admin-auth/google").send({ idToken: "x" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ADMIN_SUSPENDED");
  });

  it("login สำเร็จ → cookie admin_token + รายชื่อร้านที่ดูแล", async () => {
    googlePayload();
    db.admin.findFirst.mockResolvedValue(adminRow as any);
    db.admin.findUnique.mockResolvedValue({
      ...adminRow,
      brandMembers: [{ role: "OWNER", brand: { id: "b1", brand_name: "Shop A", status: "APPROVED", slug: "shop-a" } }],
    } as any);
    const res = await request(app).post("/admin-auth/google").send({ idToken: "x" });
    expect(res.status).toBe(200);
    expect(res.body.admin.brandMemberships).toEqual([
      { brandId: "b1", brandName: "Shop A", brandStatus: "APPROVED", role: "OWNER", slug: "shop-a" },
    ]);
    const cookie = cookieOf(res, "admin_token")!;
    expect(verifyAdminToken(cookie.split(";")[0].split("=")[1]).adminId).toBe(superAdmin.id);
  });

  it("login: ผูก googleId ให้บัญชีที่ยังไม่เคยผูก", async () => {
    googlePayload();
    db.admin.findFirst.mockResolvedValue({ ...adminRow, googleId: null } as any);
    db.admin.update.mockResolvedValue(adminRow as any);
    db.admin.findUnique.mockResolvedValue(adminRow as any);
    const res = await request(app).post("/admin-auth/google").send({ idToken: "x", platform: "mobile" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(db.admin.update).toHaveBeenCalled();
  });

  it("GET /admin-auth/me → ข้อมูล admin", async () => {
    const headers = asSuperAdmin();
    db.admin.findUnique.mockResolvedValue(adminRow as any);
    const res = await request(app).get("/admin-auth/me").set(headers);
    expect(res.status).toBe(200);
    expect(res.body.admin.id).toBe(superAdmin.id);
  });

  it("PATCH /admin-auth/me ชื่อว่าง → 400", async () => {
    const res = await request(app).patch("/admin-auth/me").set(asShopAdmin()).send({ name: "  " });
    expect(res.status).toBe(400);
  });

  it("PATCH /admin-auth/me ชื่อยาวเกิน 60 → 400", async () => {
    const res = await request(app).patch("/admin-auth/me").set(asShopAdmin()).send({ name: "ก".repeat(61) });
    expect(res.status).toBe(400);
  });

  it("PATCH /admin-auth/me แก้ชื่อสำเร็จ (trim ช่องว่าง)", async () => {
    const headers = asShopAdmin();
    db.admin.findUnique.mockResolvedValue({ ...adminRow, id: "admin-shop", role: "SHOP_ADMIN", name: "ใหม่" } as any);
    const res = await request(app).patch("/admin-auth/me").set(headers).send({ name: "  ใหม่  " });
    expect(res.status).toBe(200);
    expect(db.admin.update).toHaveBeenCalledWith({ where: { id: "admin-shop" }, data: { name: "ใหม่" } });
  });

  it("logout → ล้าง cookie admin_token", async () => {
    const res = await request(app).post("/admin-auth/logout");
    expect(res.status).toBe(200);
    expect(cookieOf(res, "admin_token")).toBeDefined();
  });

  it("dev-login: ไม่มีบัญชี admin → 404 (ไม่สร้างให้)", async () => {
    db.admin.findUnique.mockResolvedValue(null);
    const res = await request(app).post("/admin-auth/dev-login").send({ email: "x@test.com" });
    expect(res.status).toBe(404);
  });

  it("dev-login: มีบัญชี → ได้ admin token", async () => {
    db.admin.findUnique.mockResolvedValue(superAdmin as any);
    const res = await request(app).post("/admin-auth/dev-login").send({ email: superAdmin.email });
    expect(res.status).toBe(200);
    expect(verifyAdminToken(res.body.token).adminId).toBe(superAdmin.id);
  });
});
