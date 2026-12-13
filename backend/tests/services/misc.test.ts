// service อื่น ๆ: S3 utils, ตารางไซส์, ลบบัญชี, dashboard แพลตฟอร์ม, อีเมล
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import app from "../../src/app";
import { getImageUrl, deleteImage, toS3Key } from "../../src/utils/s3Utils";
import { resolveSizeChartForProduct } from "../../src/services/sizeChartService";
import { purgeUser } from "../../src/services/userDeletionService";
import { s3 } from "../../src/middlewares/upload";
import { db, asSuperAdmin } from "../helpers";

const signed = getSignedUrl as unknown as ReturnType<typeof vi.fn>;
const s3Send = s3.send as unknown as ReturnType<typeof vi.fn>;

describe("s3Utils", () => {
  it("toS3Key รับได้ทั้ง key และ URL เต็ม", () => {
    expect(toS3Key("a/b.png")).toBe("a/b.png");
    expect(toS3Key("https://bucket.s3.amazonaws.com/body-images/u%201/a.png")).toBe("body-images/u 1/a.png");
  });

  it("getImageUrl presign ครั้งเดียวต่อ key (cache + single-flight)", async () => {
    const [a, b] = await Promise.all([getImageUrl("cache-me.png"), getImageUrl("cache-me.png")]);
    const c = await getImageUrl("cache-me.png");
    expect(a).toBe(b);
    expect(c).toBe(a);
    expect(signed.mock.calls.filter((call) => call[1].input.Key === "cache-me.png")).toHaveLength(1);
  });

  it("deleteImage ล้าง cache ของ key นั้นด้วย", async () => {
    await getImageUrl("del-me.png");
    await deleteImage("del-me.png");
    await getImageUrl("del-me.png");
    expect(signed.mock.calls.filter((call) => call[1].input.Key === "del-me.png")).toHaveLength(2);
    expect(s3Send.mock.calls.some((c) => c[0].input.Key === "del-me.png")).toBe(true);
  });
});

describe("resolveSizeChartForProduct", () => {
  it("ตารางไม่ใช่ของร้าน → SIZE_CHART_NOT_FOUND", async () => {
    db.brandSizeChart.findFirst.mockResolvedValue(null);
    expect(await resolveSizeChartForProduct("b1", "sc", "top")).toEqual({ error: "SIZE_CHART_NOT_FOUND" });
  });

  it("ไม่มีข้อมูลของหมวดนี้ → SIZE_CHART_CATEGORY_MISSING", async () => {
    db.brandSizeChart.findFirst.mockResolvedValue({ name: "A", is_freesize: false, entries: [] } as any);
    expect(await resolveSizeChartForProduct("b1", "sc", "top")).toEqual({ error: "SIZE_CHART_CATEGORY_MISSING" });
  });

  it("freesize ใช้ได้แม้ไม่มีแถว", async () => {
    db.brandSizeChart.findFirst.mockResolvedValue({ name: "Free", is_freesize: true, entries: [{ rows: [] }] } as any);
    expect(await resolveSizeChartForProduct("b1", "sc", "dress")).toEqual({ rows: [], chartName: "Free" });
  });

  it("set ต้องมีทั้ง top และ bottom", async () => {
    db.brandSizeChart.findFirst.mockResolvedValue({ name: "S", is_freesize: false, entries: [] } as any);
    db.brandSizeChartEntry.findMany.mockResolvedValue([{ category: "top", rows: [{ size: "M" }] }] as any);
    expect(await resolveSizeChartForProduct("b1", "sc", "set")).toEqual({ error: "SIZE_CHART_CATEGORY_MISSING" });

    db.brandSizeChartEntry.findMany.mockResolvedValue([
      { category: "top", rows: [{ size: "M" }] },
      { category: "bottom", rows: [{ size: "L" }] },
    ] as any);
    expect(await resolveSizeChartForProduct("b1", "sc", "set")).toEqual({ rows: [{ size: "M" }, { size: "L" }], chartName: "S" });
  });
});

describe("purgeUser (ลบบัญชี + ไฟล์ทั้งหมด)", () => {
  it("ลบไฟล์ทุกที่ (ไม่ซ้ำ) หลังลบ DB และไม่ล้มถ้าลบไฟล์บางไฟล์ไม่ได้", async () => {
    db.image.findMany.mockResolvedValue([{ s3: "https://b.s3.amazonaws.com/x.png" }] as any);
    db.clothing.findMany.mockResolvedValue([{ image_url: "x.png" }] as any); // ซ้ำกับรูปบน
    db.tryOnLog.findMany
      .mockResolvedValueOnce([{ result_s3_key: "tryon/y.jpg" }] as any)
      .mockResolvedValueOnce([]); // ไม่มีใครใช้ไฟล์ร่วม
    s3Send.mockRejectedValueOnce(new Error("s3 down"));

    await expect(purgeUser("u1")).resolves.toBeUndefined();

    const deleted = s3Send.mock.calls.map((c) => c[0].input.Key).sort();
    expect(deleted).toEqual(["tryon/y.jpg", "x.png"]);
    expect(db.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
  });

  it("ไม่ลบภาพลองชุดที่ผู้ใช้อื่นยังใช้ร่วมกันผ่าน cache", async () => {
    db.image.findMany.mockResolvedValue([]);
    db.clothing.findMany.mockResolvedValue([]);
    db.tryOnLog.findMany
      .mockResolvedValueOnce([{ result_s3_key: "tryon/shared.jpg" }, { result_s3_key: "tryon/own.jpg" }] as any)
      .mockResolvedValueOnce([{ result_s3_key: "tryon/shared.jpg" }] as any);

    await purgeUser("u1");

    expect(s3Send.mock.calls.map((c) => c[0].input.Key)).toEqual(["tryon/own.jpg"]);
  });
});

describe("GET /admin/dashboard", () => {
  const mockDashboard = () => {
    db.brand.findMany.mockResolvedValue([] as any);
    db.brand.count.mockResolvedValue(0);
    db.tryOnLog.count.mockResolvedValue(0);
    db.tryOnLog.findMany.mockResolvedValue([] as any);
    (db.tryOnLog.groupBy as any).mockResolvedValue([]);
    (db.tryOnLog.aggregate as any).mockResolvedValue({ _sum: { cost: null }, _avg: { duration_ms: null } });
    db.appeal.count.mockResolvedValue(2);
    db.ownerTransferRequest.count.mockResolvedValue(0);
    db.aiReport.count.mockResolvedValue(0);
    db.$queryRaw.mockResolvedValue([] as any);
  };

  it.each(["day", "week", "month", "year"])("range=%s → 200", async (range) => {
    const headers = asSuperAdmin();
    mockDashboard();
    const res = await request(app).get(`/admin/dashboard?range=${range}`).set(headers);
    expect(res.status).toBe(200);
  });

  it("range แปลก → ใช้ day", async () => {
    const headers = asSuperAdmin();
    mockDashboard();
    const res = await request(app).get("/admin/dashboard?range=decade").set(headers);
    expect(res.status).toBe(200);
  });

  it("custom range", async () => {
    const headers = asSuperAdmin();
    mockDashboard();
    const res = await request(app).get("/admin/dashboard?range=custom&from=2026-01-01&to=2026-01-31").set(headers);
    expect(res.status).toBe(200);
  });
});
