import { describe, it, expect, vi } from "vitest";
import { isTransientDbError, withDbRetry } from "../../src/utils/dbRetry";

const transient = { code: "P1017" };

describe("isTransientDbError", () => {
  it.each<[string, unknown]>([
    ["P1001", { code: "P1001" }],
    ["P2010 จาก SocketTimeout", { code: "P2010", meta: { driverAdapterError: { cause: { kind: "SocketTimeout" } } } }],
    ["P2010 InvalidArg ที่ข้อความบอก timeout", { code: "P2010", meta: { code: "InvalidArg", message: "query timed out" } }],
    ["DriverAdapterError", { name: "DriverAdapterError", cause: { kind: "SocketTimeout" } }],
  ])("%s → retry ได้", (_label, error) => expect(isTransientDbError(error)).toBe(true));

  it.each<[string, unknown]>([
    ["ข้อมูลซ้ำ P2002", { code: "P2002" }],
    ["P2010 ทั่วไป", { code: "P2010" }],
    ["null", null],
    ["string", "boom"],
  ])("%s → ไม่ retry", (_label, error) => expect(isTransientDbError(error)).toBe(false));
});

describe("withDbRetry", () => {
  it("ล้มครั้งแรกเพราะ connection → ลองใหม่แล้วสำเร็จ", async () => {
    const op = vi.fn().mockRejectedValueOnce(transient).mockResolvedValueOnce("ok");
    await expect(withDbRetry(op, { delayMs: 0 })).resolves.toBe("ok");
    expect(op).toHaveBeenCalledTimes(2);
  });

  it("error อื่น → โยนทันที ไม่ลองซ้ำ", async () => {
    const op = vi.fn().mockRejectedValue({ code: "P2002" });
    await expect(withDbRetry(op, { delayMs: 0 })).rejects.toEqual({ code: "P2002" });
    expect(op).toHaveBeenCalledTimes(1);
  });

  it("ล้มครบจำนวนครั้ง → โยน error สุดท้าย", async () => {
    const op = vi.fn().mockRejectedValue(transient);
    await expect(withDbRetry(op, { attempts: 3, delayMs: 0 })).rejects.toEqual(transient);
    expect(op).toHaveBeenCalledTimes(3);
  });
});
