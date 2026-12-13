// Provider ของ try-on: BFL (submit → poll) และ fal.ai
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const input = { personUrl: "https://s3.test/person.jpg", garmentUrl: "https://s3.test/garment.jpg", prompt: "wear" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// key ถูกอ่านตอนโหลดโมดูล → ต้องตั้ง env แล้ว import ใหม่ทุกครั้ง
const load = async (env: Record<string, string>) => {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.resetModules();
  const { runProvider } = await import("../../src/services/tryon/providers");
  const { fal } = await import("@fal-ai/client");
  return { runProvider, subscribe: fal.subscribe as unknown as ReturnType<typeof vi.fn> };
};

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** รัน BFL โดยเร่งเวลา poll — คืนผลลัพธ์หรือ error */
const runBfl = async () => {
  const { runProvider } = await load({ BFL_API_KEY: "bfl-key" });
  vi.useFakeTimers();
  const settled = runProvider("bfl", input).catch((e: unknown) => e);
  await vi.advanceTimersByTimeAsync(70_000);
  return settled as Promise<any>;
};

describe("BFL", () => {
  it("ไม่มี key → BFL_DISABLED (ให้ไปตัวสำรอง) และไม่ยิง network", async () => {
    const { runProvider } = await load({ BFL_API_KEY: "" });
    await expect(runProvider("bfl", input)).rejects.toMatchObject({ code: "BFL_DISABLED", retryable: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("submit → poll จน Ready (ทน poll ผิดพลาดชั่วคราว) และคิดราคาจาก credit", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ id: "job-1", polling_url: "https://poll.test/1", cost: 4 }))
      .mockResolvedValueOnce(json({}, 500))
      .mockResolvedValueOnce(json({ status: "Pending" }))
      .mockResolvedValueOnce(json({ status: "Ready", result: { sample: "https://img.test/out.jpg" } }));
    const result = await runBfl();
    expect(result).toMatchObject({ imageUrl: "https://img.test/out.jpg", requestId: "job-1", model: "bfl/vto-v2" });
    expect(result.cost).toBeCloseTo(0.04);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ person: input.personUrl, garment: input.garmentUrl });
    expect(fetchMock.mock.calls[1][0]).toBe("https://poll.test/1");
  });

  it("ไม่มี polling_url → ใช้ get_result ตาม id, ไม่มี cost → 0", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ id: "job-2" }))
      .mockResolvedValueOnce(json({ status: "Ready", result: { sample: "https://img.test/o.jpg" } }));
    expect((await runBfl()).cost).toBe(0);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/v1\/get_result\?id=job-2$/);
  });

  it.each([
    [402, "BFL_AUTH_OR_CREDIT", true],
    [403, "BFL_AUTH_OR_CREDIT", true],
    [500, "BFL_ERROR", true],
    [422, "BFL_ERROR", false],
    [400, "BFL_ERROR", false],
  ])("submit ตอบ %i → %s (retryable=%s)", async (status, code, retryable) => {
    fetchMock.mockResolvedValueOnce(json({}, status));
    expect(await runBfl()).toMatchObject({ code, retryable });
  });

  it.each([
    ["Content Moderated", "BFL_MODERATED", false],
    ["Error", "BFL_FAILED", true],
    ["Ready", "BFL_NO_IMAGE", true],
  ])("poll ได้ %s (ไม่มีภาพ) → %s", async (status, code, retryable) => {
    fetchMock.mockResolvedValueOnce(json({ id: "j" })).mockResolvedValueOnce(json({ status }));
    expect(await runBfl()).toMatchObject({ code, retryable });
  });

  it("ค้าง Pending เกิน 60 วินาที → BFL_TIMEOUT", async () => {
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === "POST" ? json({ id: "j" }) : json({ status: "Pending" })
    );
    expect(await runBfl()).toMatchObject({ code: "BFL_TIMEOUT", retryable: true });
  });
});

describe("fal.ai", () => {
  it("ไม่มี key → FAL_DISABLED", async () => {
    const { runProvider } = await load({ FAL_KEY: "" });
    await expect(runProvider("fal", input)).rejects.toMatchObject({ code: "FAL_DISABLED", retryable: true });
  });

  it("vto / edit ส่งรูปในรูปแบบของแต่ละโมเดล", async () => {
    const { runProvider, subscribe } = await load({ FAL_KEY: "k" });
    subscribe.mockResolvedValue({ data: { images: [{ url: "https://img.test/f.jpg" }] }, requestId: "r1" });
    expect(await runProvider("fal", input)).toMatchObject({ imageUrl: "https://img.test/f.jpg", requestId: "r1" });
    await runProvider("fal-edit", input);
    expect(subscribe.mock.calls[0][1].input).toMatchObject({ human_image_url: input.personUrl, garment_image_url: input.garmentUrl });
    expect(subscribe.mock.calls[1][1].input.image_urls).toEqual([input.personUrl, input.garmentUrl]);
  });

  it("ตอบกลับโดยไม่มีภาพ → FAL_NO_IMAGE", async () => {
    const { runProvider, subscribe } = await load({ FAL_KEY: "k" });
    subscribe.mockResolvedValue({ data: {} });
    await expect(runProvider("fal", input)).rejects.toMatchObject({ code: "FAL_NO_IMAGE", retryable: true });
  });

  it.each([
    [401, "FAL_AUTH_OR_CREDIT", true],
    [422, "FAL_INVALID_INPUT", false],
    [503, "FAL_ERROR", true],
  ])("error %i → %s", async (status, code, retryable) => {
    const { runProvider, subscribe } = await load({ FAL_KEY: "k" });
    subscribe.mockRejectedValue(Object.assign(new Error("x"), { status }));
    await expect(runProvider("fal", input)).rejects.toMatchObject({ code, retryable });
  });
});
