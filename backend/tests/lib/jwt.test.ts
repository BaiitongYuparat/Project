import { describe, it, expect } from "vitest";
import jwt from "jsonwebtoken";
import {
  signToken,
  verifyToken,
  signAdminToken,
  verifyAdminToken,
  signAppealToken,
  verifyAppealToken,
} from "../../lib/jwt";

describe("JWT — token ฝั่ง user", () => {
  it("sign แล้ว verify ได้ userId เดิม", () => {
    const token = signToken("user-1");
    expect(verifyToken(token)).toEqual({ userId: "user-1" });
  });

  it("token ที่ถูกแก้ไขต้อง verify ไม่ผ่าน", () => {
    const token = signToken("user-1");
    expect(() => verifyToken(token + "x")).toThrow(jwt.JsonWebTokenError);
  });

  it("token ที่ sign ด้วย secret อื่นต้องไม่ผ่าน", () => {
    const fake = jwt.sign({ userId: "user-1" }, "other-secret");
    expect(() => verifyToken(fake)).toThrow(jwt.JsonWebTokenError);
  });

  it("token หมดอายุต้องโยน TokenExpiredError", () => {
    const expired = jwt.sign({ userId: "user-1", exp: Math.floor(Date.now() / 1000) - 10 }, "test-secret");
    expect(() => verifyToken(expired)).toThrow(jwt.TokenExpiredError);
  });

  it("payload ไม่มี userId ต้องไม่ผ่าน", () => {
    const bad = jwt.sign({ foo: "bar" }, "test-secret");
    expect(() => verifyToken(bad)).toThrow(/Invalid token payload/);
  });
});

describe("JWT — แยก audience ระหว่าง user / admin / appeal", () => {
  it("admin token verify ได้ adminId", () => {
    expect(verifyAdminToken(signAdminToken("admin-1"))).toEqual({ adminId: "admin-1" });
  });

  it("เอา token ของ user ไปใช้เป็น admin token ไม่ได้", () => {
    expect(() => verifyAdminToken(signToken("user-1"))).toThrow(jwt.JsonWebTokenError);
  });

  it("appeal token verify ได้ scope = appeal", () => {
    expect(verifyAppealToken(signAppealToken("user-1"))).toEqual({ userId: "user-1", scope: "appeal" });
  });

  it("เอา admin token ไปใช้เป็น appeal token ไม่ได้", () => {
    expect(() => verifyAppealToken(signAdminToken("admin-1"))).toThrow(jwt.JsonWebTokenError);
  });
});
