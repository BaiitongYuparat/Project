import { describe, it, expect, vi, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import app from "../../src/app";
import { rateLimit } from "../../src/middlewares/rateLimit";
import { s3 } from "../../src/middlewares/upload";
import { ai } from "../../lib/gemini";
import { db, shopper, asShopper, tinyPng } from "../helpers";

const generateContent = ai.models.generateContent as unknown as ReturnType<typeof vi.fn>;

describe("rateLimit", () => {
  afterEach(() => vi.useRealTimers());

  it("นับแยกตาม key, ครบแล้ว 429, พ้นช่วงเวลาแล้วใช้ได้อีก", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000_000 });
    const mini = express();
    mini.get(
      "/",
      rateLimit({
        windows: [{ windowMs: 60_000, max: 2 }, { windowMs: 3_600_000, max: 3 }],
        keyOf: (req) => String(req.query.k),
        message: (w) => `รอ ${w}`,
      }),
      (_req, res) => { res.send("ok"); }
    );
    const hit = (k = "a") => request(mini).get(`/?k=${k}`);

    expect((await hit()).status).toBe(200);
    expect((await hit()).status).toBe(200);
    const blocked = await hit();
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBe("60");
    expect(blocked.body).toEqual({ message: "รอ 1 นาที", error: "รอ 1 นาที", reason: "รอ 1 นาที" });
    expect((await hit("b")).status).toBe(200);

    vi.setSystemTime(1_000_000 + 60_000);
    expect((await hit()).status).toBe(200); // ครั้งที่ 3 ของชั่วโมง
    const hourly = await hit();
    expect(hourly.status).toBe(429);
    expect(hourly.headers["retry-after"]).toBe("3540");
  });
});

describe("endpoint ที่มีค่าใช้จ่ายถูกจำกัดความถี่", () => {
  it("POST /images/verify/:angle เกิน 12 ครั้ง/นาที → 429 และไม่เรียก AI", async () => {
    const headers = asShopper({ ...shopper, id: "rl-image" });
    const send = () => request(app).post("/images/verify/front").set(headers).attach("image", tinyPng, "a.png");
    generateContent.mockReset().mockResolvedValue({ text: "{}" });
    for (let i = 0; i < 12; i++) expect((await send()).status).not.toBe(429);
    generateContent.mockClear();
    expect((await request(app).post("/images/verify/front").set(headers)).status).toBe(429);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("POST /body-type/analyze เกิน 5 ครั้ง/นาที → 429", async () => {
    const headers = asShopper({ ...shopper, id: "rl-body" });
    db.body.findFirst.mockResolvedValue(null);
    const send = () => request(app).post("/body-type/analyze").set(headers);
    for (let i = 0; i < 5; i++) expect((await send()).status).toBe(404);
    expect((await send()).status).toBe(429);
  });

  it("POST /brands/register เกิน 20 ครั้ง/ชั่วโมงต่อ IP → 429", async () => {
    const send = () => request(app).post("/brands/register").send({});
    for (let i = 0; i < 20; i++) expect((await send()).status).toBe(400);
    expect((await send()).status).toBe(429);
    expect(s3.send).not.toHaveBeenCalled();
  });
});
