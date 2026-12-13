import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

// โหลดโมดูลใหม่ทุกเทสต์ (ตัวนับ/cooldown เป็น state ระดับโมดูล) และ mock alertService เพื่อดูว่าเรียก raiseAlert เมื่อไร
const raiseAlert = vi.fn(async () => {});
let config: Record<string, unknown>;

const buildApp = async () => {
  vi.resetModules();
  vi.doMock("../../src/services/alertService", () => ({
    getAlertConfig: vi.fn(async () => config),
    raiseAlert,
  }));
  const { requestMonitor } = await import("../../src/middlewares/requestMonitor");

  const app = express();
  app.use(requestMonitor);
  // จำลอง authMiddleware ที่ทำงานหลัง monitor — แนบ user ผ่าน header
  app.use((req, _res, next) => {
    const uid = req.header("x-test-user");
    if (uid) (req as any).user = { id: uid };
    next();
  });
  app.get("/ping", (_req, res) => res.json({ ok: true }));
  app.post("/auth/google", (_req, res) => res.status(401).json({ message: "bad" }));
  app.post("/other/login", (_req, res) => res.status(401).json({ message: "bad" }));
  return app;
};

const baseConfig = {
  enabled: true,
  flood_per_min: 3,
  auth_fail_per_5min: 3,
  ai_fail_per_hour: 10,
  ai_cost_per_day: 20,
};

const fire = async (n: number, fn: () => Promise<unknown>) => {
  for (let i = 0; i < n; i++) await fn();
};

beforeEach(() => {
  raiseAlert.mockClear();
  config = { ...baseConfig };
});

describe("requestMonitor — API_FLOOD", () => {
  it("เกินเกณฑ์ → raise 1 ครั้ง พร้อม ip และ endpoint จริง", async () => {
    const app = await buildApp();
    await fire(3, () => request(app).get("/ping"));
    await vi.waitFor(() => expect(raiseAlert).toHaveBeenCalledTimes(1));
    const arg = (raiseAlert.mock.calls[0] as any[])[0];
    expect(arg.type).toBe("API_FLOOD");
    expect(arg.dedupeKey).toMatch(/^API_FLOOD:ip:/);
    expect(arg.detail.ip).not.toBe("unknown");
    expect(arg.detail.endpoint).toBe("GET /ping");
    expect(arg.detail.requests).toBe(3);
  });

  it("ต่ำกว่าเกณฑ์ → ไม่ raise", async () => {
    const app = await buildApp();
    await fire(2, () => request(app).get("/ping"));
    await new Promise((r) => setTimeout(r, 50));
    expect(raiseAlert).not.toHaveBeenCalled();
  });

  it("ยิงต่อหลังเกินเกณฑ์ → cooldown ทำให้ raise แค่ครั้งเดียว", async () => {
    const app = await buildApp();
    await fire(8, () => request(app).get("/ping"));
    await vi.waitFor(() => expect(raiseAlert).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(raiseAlert).toHaveBeenCalledTimes(1);
  });

  it("นับต่อบัญชีเมื่อล็อกอินแล้ว (dedupeKey เป็น user:)", async () => {
    const app = await buildApp();
    await fire(3, () => request(app).get("/ping").set("x-test-user", "u1"));
    await vi.waitFor(() => expect(raiseAlert).toHaveBeenCalledTimes(1));
    const arg = (raiseAlert.mock.calls[0] as any[])[0];
    expect(arg.dedupeKey).toBe("API_FLOOD:user:u1");
    expect(arg.detail.user_id).toBe("u1");
  });
});

describe("requestMonitor — AUTH_FAILURE", () => {
  it("401 บน /auth ซ้ำถึงเกณฑ์ → raise", async () => {
    const app = await buildApp();
    // เกณฑ์ flood สูงไว้ ไม่ให้ปนกับ API_FLOOD
    config = { ...baseConfig, flood_per_min: 1000 };
    await fire(3, () => request(app).post("/auth/google").send({}));
    await vi.waitFor(() => expect(raiseAlert).toHaveBeenCalledTimes(1));
    const arg = (raiseAlert.mock.calls[0] as any[])[0];
    expect(arg.type).toBe("AUTH_FAILURE");
    expect(arg.detail.failures).toBe(3);
    expect(arg.detail.endpoint).toBe("POST /auth/google");
  });

  it("401 บน path อื่นที่ไม่ใช่ auth → ไม่นับ", async () => {
    config = { ...baseConfig, flood_per_min: 1000 };
    const app = await buildApp();
    await fire(5, () => request(app).post("/other/login").send({}));
    await new Promise((r) => setTimeout(r, 50));
    expect(raiseAlert).not.toHaveBeenCalled();
  });
});

describe("requestMonitor — ข้อยกเว้น", () => {
  it("enabled = false → ไม่ raise เลย", async () => {
    config = { ...baseConfig, enabled: false };
    const app = await buildApp();
    await fire(6, () => request(app).get("/ping"));
    await new Promise((r) => setTimeout(r, 50));
    expect(raiseAlert).not.toHaveBeenCalled();
  });

  it("OPTIONS (CORS preflight) ไม่ถูกนับ", async () => {
    const app = await buildApp();
    await fire(6, () => request(app).options("/ping"));
    await new Promise((r) => setTimeout(r, 50));
    expect(raiseAlert).not.toHaveBeenCalled();
  });

  it("raiseAlert พัง → response ปกติ ไม่กระทบผู้ใช้", async () => {
    raiseAlert.mockRejectedValueOnce(new Error("boom"));
    const app = await buildApp();
    const results: number[] = [];
    for (let i = 0; i < 4; i++) results.push((await request(app).get("/ping")).status);
    expect(results.every((s) => s === 200)).toBe(true);
  });
});
