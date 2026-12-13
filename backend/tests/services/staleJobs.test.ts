import { describe, it, expect } from "vitest";
import { failStaleTryOns, STALE_AFTER_MS } from "../../src/services/tryon/staleJobs";
import { db } from "../helpers";

describe("failStaleTryOns (งานค้างจากการ restart)", () => {
  it("ปิดเฉพาะ PENDING ที่เก่ากว่ากำหนด งานใหม่ไม่โดน", async () => {
    db.tryOnLog.updateMany.mockResolvedValue({ count: 2 });
    const before = Date.now();
    expect(await failStaleTryOns()).toBe(2);
    const { where, data } = db.tryOnLog.updateMany.mock.calls[0][0] as any;
    expect(where.status).toBe("PENDING");
    const age = before - where.created_at.lt.getTime();
    expect(Math.abs(age - STALE_AFTER_MS)).toBeLessThan(1000);
    expect(data).toEqual({ status: "FAILED", error_code: "INTERRUPTED" });
  });

  it("DB ล่ม → ไม่ throw", async () => {
    db.tryOnLog.updateMany.mockRejectedValue(new Error("down"));
    expect(await failStaleTryOns()).toBe(0);
  });
});
