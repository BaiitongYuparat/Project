// อัปโหลดรูปใน test playground ของ AI Prompt (เก็บใน memory)
import { describe, it, expect } from "vitest";
import express, { type Request, type Response } from "express";
import request from "supertest";
import { aiPromptUpload, handleAiPromptUploadError } from "../../src/middlewares/aiPromptUpload";
import { tinyPng } from "../helpers";

const app = express();
app.post("/", aiPromptUpload.any(), handleAiPromptUploadError, (req: Request, res: Response) => {
  res.json({ files: (req.files as Express.Multer.File[]).length });
});
const png = { filename: "a.png", contentType: "image/png" };

describe("aiPromptUpload", () => {
  it("รูปภาพ → ผ่าน", async () => {
    const res = await request(app).post("/").attach("image", tinyPng, png);
    expect(res.body).toEqual({ files: 1 });
  });

  it("ไม่ใช่รูป → 400", async () => {
    const res = await request(app).post("/").attach("f", Buffer.from("x"), { filename: "a.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/เฉพาะไฟล์รูปภาพ/);
  });

  it("เกิน 5MB → 400", async () => {
    const res = await request(app).post("/").attach("image", Buffer.alloc(5 * 1024 * 1024 + 1), png);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/5MB/);
  });

  it("เกิน 3 ไฟล์ → 400", async () => {
    const req = request(app).post("/");
    for (let i = 0; i < 4; i++) req.attach(`image${i}`, tinyPng, png);
    const res = await req;
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/3 ไฟล์/);
  });
});
