import { submitAiReport, AI_REPORT_TITLE } from "../service/aiReportService";
import { getMyAppeals, submitAppeal, toAppealSummary, type Appeal } from "../service/appealService";
import { loginWithGoogle, logout } from "../service/authservice";
import { getBodyImages, saveBodyImages, verifyBodyImage } from "../service/bodyImageService";
import { analyzeErrorOf, getBodyType } from "../service/bodyTypeService";
import { addFavorite, getFavoriteIds, getFavoriteProducts, removeFavorite } from "../service/favoriteService";
import { getProductById, getProducts } from "../service/productService";
import { getStylistLooks } from "../service/stylistService";
import {
  failedJobMessage,
  startTryOn,
  TryOnWaitError,
  tryOnErrorMessage,
  waitForTryOn,
} from "../service/tryonService";
import { setConsent } from "../service/userconsentservice";
import { deleteMyAccount, updateMe } from "../service/userservice";
import { fail, ok, on, requests, sent, sequence, setupScreenTests } from "./helpers";

setupScreenTests();

const job = (status: string) => ok({ id: "t1", status, error_code: null, image_url: null });

describe("tryonService", () => {
  it("startTryOn ส่งมุม ผู้ลอง และสินค้าทุกชิ้นในคำขอเดียว", async () => {
    on("POST /tryon", ok({ id: "t1", status: "PENDING" }));
    const input = {
      view: "front" as const,
      source: { type: "model" as const, model_id: "m1" },
      items: [{ product_id: "a", color_id: "c1" }, { product_id: "b" }],
      regenerate: false,
    };
    await expect(startTryOn(input)).resolves.toEqual({ id: "t1", status: "PENDING" });
    expect(sent("POST /tryon").map((r) => r.body)).toEqual([input]);
  });

  describe("waitForTryOn", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("poll ทุก 2 วินาทีจนงานเสร็จ", async () => {
      on("GET /tryon/t1", sequence(job("PENDING"), job("PENDING"), job("SUCCESS")));
      const wait = waitForTryOn("t1", new AbortController().signal);
      await jest.advanceTimersByTimeAsync(4000);
      expect(sent("GET /tryon/t1")).toHaveLength(2);
      await jest.advanceTimersByTimeAsync(2000);
      await expect(wait).resolves.toMatchObject({ status: "SUCCESS" });
    });

    it("งาน FAILED → คืนผลทันที ไม่ poll ต่อ", async () => {
      on("GET /tryon/t1", job("FAILED"));
      const wait = waitForTryOn("t1", new AbortController().signal);
      await jest.advanceTimersByTimeAsync(2000);
      await expect(wait).resolves.toMatchObject({ status: "FAILED" });
      await jest.advanceTimersByTimeAsync(10_000);
      expect(sent("GET /tryon/t1")).toHaveLength(1);
    });

    it("ยกเลิกกลางทาง → หยุด poll และโยน aborted", async () => {
      on("GET /tryon/t1", job("PENDING"));
      const controller = new AbortController();
      const wait = waitForTryOn("t1", controller.signal);
      const result = expect(wait).rejects.toMatchObject({ reason: "aborted" });
      await jest.advanceTimersByTimeAsync(2000);
      controller.abort();
      await jest.advanceTimersByTimeAsync(10_000);
      await result;
      expect(sent("GET /tryon/t1")).toHaveLength(1);
    });

    it("เกิน 4 นาที → โยน timeout", async () => {
      on("GET /tryon/t1", job("PENDING"));
      const wait = waitForTryOn("t1", new AbortController().signal);
      const result = expect(wait).rejects.toMatchObject({ reason: "timeout" });
      await jest.advanceTimersByTimeAsync(4 * 60 * 1000 + 2000);
      await result;
    });
  });

  it("ข้อความ error: ใช้ของ backend ก่อน ถ้าไม่มีใช้ข้อความกลาง", async () => {
    on("POST /tryon", fail(429, { message: "ใช้ครบโควตาวันนี้แล้ว" }));
    const err = await startTryOn({ view: "front", source: { type: "body" }, items: [] }).catch((e) => e);
    expect(tryOnErrorMessage(err)).toBe("ใช้ครบโควตาวันนี้แล้ว");
    expect(tryOnErrorMessage(new TryOnWaitError("timeout"))).toMatch(/นานเกินไป/);
    expect(tryOnErrorMessage(new Error("boom"))).toMatch(/สร้างภาพไม่สำเร็จ/);
  });

  it.each([
    ["BFL_MODERATED", /ตรวจสอบรูปไม่ผ่าน/],
    ["FAL_INVALID_INPUT", /ตรวจสอบรูปไม่ผ่าน/],
    ["BFL_TIMEOUT", /นานเกินไป/],
    [null, /สร้างภาพไม่สำเร็จ/],
  ])("error_code %s → ข้อความที่ผู้ใช้เข้าใจ", (code, message) => {
    expect(failedJobMessage(code)).toMatch(message);
  });
});

describe("สินค้าและรายการโปรด", () => {
  it("แกะข้อมูลออกจากซองที่ backend ห่อมา", async () => {
    on("GET /products", ok({ products: [{ id: "p1" }] }));
    on("GET /products/p1", ok({ product: { id: "p1" } }));
    on("GET /favorites/ids", ok({ ids: ["p1"] }));
    on("GET /favorites", ok({ products: [{ id: "p1" }] }));
    await expect(getProducts()).resolves.toEqual([{ id: "p1" }]);
    await expect(getProductById("p1")).resolves.toEqual({ id: "p1" });
    await expect(getFavoriteIds()).resolves.toEqual(["p1"]);
    await expect(getFavoriteProducts()).resolves.toEqual([{ id: "p1" }]);
  });

  it("เพิ่ม/ลบรายการโปรด", async () => {
    on("POST /favorites", ok());
    on("DELETE /favorites/p1", ok());
    await addFavorite("p1");
    await removeFavorite("p1");
    expect(sent("POST /favorites")[0].body).toEqual({ product_id: "p1" });
    expect(sent("DELETE /favorites/p1")).toHaveLength(1);
  });
});

describe("stylistService", () => {
  it("ไม่ระบุร้าน/รีเฟรช → ส่งค่าเริ่มต้นให้ชัดเจน", async () => {
    on("POST /stylist/looks", ok({ data: { looks: [] } }));
    await expect(getStylistLooks("เดท")).resolves.toEqual({ looks: [] });
    await getStylistLooks("เดท", { brandId: "b1", refresh: true });
    expect(requests.map((r) => r.body)).toEqual([
      { occasion: "เดท", refresh: false, brand_id: null },
      { occasion: "เดท", refresh: true, brand_id: "b1" },
    ]);
  });
});

describe("appealService — แอปไม่มี cookie จึงส่ง token ทาง header", () => {
  const appeal = {
    id: "ap1", user_id: "u1", title: "ขอปลด", message: "เหตุผล", status: "PENDING", admin_note: null,
    decided_by: "admin-9", decided_at: null, created_at: "2026-01-01", updated_at: "2026-01-01",
  } as Appeal;

  it("ยื่นและดูคำร้องด้วย x-appeal-token", async () => {
    on("POST /appeals", ok({ appeal }));
    on("GET /appeals/mine", ok({ appeals: [appeal] }));
    await submitAppeal("ap-token", { title: "ขอปลด", message: "เหตุผล" });
    await expect(getMyAppeals("ap-token")).resolves.toEqual([appeal]);
    expect(requests.map((r) => r.headers["x-appeal-token"])).toEqual(["ap-token", "ap-token"]);
  });

  it("toAppealSummary เก็บเฉพาะข้อมูลที่ต้องแสดง", () => {
    expect(toAppealSummary(appeal)).toEqual({
      id: "ap1", status: "PENDING", admin_note: null, created_at: "2026-01-01", decided_at: null,
    });
  });
});

describe("รูปและข้อมูลร่างกาย", () => {
  it("ตรวจรูปตามมุม ได้ tempKey แล้วบันทึกกับ body", async () => {
    on("POST /images/verify/front", ok({ tempKey: "tmp/front" }));
    on("POST /images/body", ok());
    on("GET /images/body/bd1", ok({ data: [{ angle: "front", s3: "https://s3/f" }] }));
    const append = jest.spyOn(FormData.prototype, "append");

    await expect(verifyBodyImage("front", { uri: "file:///a.png", mimeType: "image/png" })).resolves.toBe("tmp/front");
    expect(append).toHaveBeenCalledWith("image", { uri: "file:///a.png", name: "front.png", type: "image/png" });

    await saveBodyImages("bd1", { front: "tmp/front" });
    expect(sent("POST /images/body")[0].body).toEqual({ body_id: "bd1", tempKeys: { front: "tmp/front" } });
    await expect(getBodyImages("bd1")).resolves.toEqual([{ angle: "front", s3: "https://s3/f" }]);
  });

  it("ผลวิเคราะห์รูปร่าง", async () => {
    on("GET /body-type", ok({ data: { body_type: "pear" } }));
    await expect(getBodyType()).resolves.toEqual({ body_type: "pear" });
  });

  it.each([
    [404, "", "no_body"],
    [400, "Body data incomplete", "incomplete"],
    [400, "Gender is required", "no_gender"],
    [500, "boom", "other"],
  ])("analyzeErrorOf %s %s → %s", (status, message, kind) => {
    expect(analyzeErrorOf({ response: { status, data: { message } } }).kind).toBe(kind);
  });

  it("เน็ตหลุด (ไม่มี response) → other", () => {
    expect(analyzeErrorOf(new Error("Network Error")).kind).toBe("other");
  });
});

describe("บัญชี", () => {
  it("login ด้วย Google ระบุว่ามาจากมือถือ", async () => {
    on("POST /auth/google", ok({ token: "jwt" }));
    await expect(loginWithGoogle("id-token")).resolves.toEqual({ token: "jwt" });
    expect(requests[0].body).toEqual({ idToken: "id-token", platform: "mobile" });
  });

  it("login/logout ไม่สำเร็จ → โยน error ให้ผู้เรียกจัดการ", async () => {
    on("POST /auth/google", fail(403, { code: "USER_SUSPENDED" }));
    on("POST /auth/logout", fail(500));
    await expect(loginWithGoogle("x")).rejects.toMatchObject({ response: { status: 403 } });
    await expect(logout()).rejects.toMatchObject({ response: { status: 500 } });
  });

  it("แก้ข้อมูล ให้ความยินยอม และลบบัญชีตัวเอง", async () => {
    on("PUT /user", ok({ id: "u1" }));
    on("POST /userconsent", ok());
    on("DELETE /user", ok());
    await updateMe({ gender: "MALE" });
    await setConsent([{ type: "body_data", granted: true }]);
    await deleteMyAccount();
    expect(sent("PUT /user")[0].body).toEqual({ gender: "MALE" });
    expect(sent("POST /userconsent")[0].body).toEqual({ consents: [{ type: "body_data", granted: true }] });
    expect(sent("DELETE /user")).toHaveLength(1);
  });
});

describe("aiReportService", () => {
  it("ส่งเป็นฟอร์ม ผูกกับภาพที่รายงาน", async () => {
    on("POST /ai-reports", ok());
    const append = jest.spyOn(FormData.prototype, "append");
    await submitAiReport({ message: "แขนผิดรูป", try_on_log_id: "t1" });
    expect(Object.fromEntries(append.mock.calls as unknown as [string, string][])).toEqual({
      category: "TRY_ON", title: AI_REPORT_TITLE, message: "แขนผิดรูป", try_on_log_id: "t1",
    });
  });
});
