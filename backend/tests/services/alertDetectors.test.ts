import { describe, it, expect, vi, beforeEach } from "vitest";

const raiseAlert = vi.fn(async () => {});
let config: Record<string, unknown>;

const baseConfig = {
  enabled: true,
  flood_per_min: 120,
  auth_fail_per_5min: 10,
  ai_fail_per_hour: 10,
  ai_cost_per_day: 20,
};

const load = async (counts: { failed?: number; cost?: number | null }) => {
  vi.resetModules();
  vi.doMock("../../src/services/alertService", () => ({
    getAlertConfig: vi.fn(async () => config),
    raiseAlert,
  }));
  const { prisma } = (await import("../../lib/prisma")) as any;
  prisma.tryOnLog.count.mockResolvedValue(counts.failed ?? 0);
  prisma.tryOnLog.aggregate.mockResolvedValue({ _sum: { cost: counts.cost ?? null } });
  const { runAlertDetectors } = await import("../../src/services/alertDetectors");
  return { prisma, runAlertDetectors };
};

const types = () => raiseAlert.mock.calls.map((c) => (c as any[])[0].type);
const call = (type: string) => (raiseAlert.mock.calls.map((c) => (c as any[])[0]) as any[]).find((a) => a.type === type);

beforeEach(() => {
  raiseAlert.mockClear();
  config = { ...baseConfig };
});

describe("runAlertDetectors", () => {
  it("ทุกค่าต่ำกว่าเกณฑ์ → ไม่ raise", async () => {
    const { runAlertDetectors } = await load({ failed: 9, cost: 19.99 });
    await runAlertDetectors();
    expect(raiseAlert).not.toHaveBeenCalled();
  });

  it("AI_ERROR_SPIKE: ถึงเกณฑ์ = WARN, 3 เท่า = CRITICAL", async () => {
    let { runAlertDetectors } = await load({ failed: 10 });
    await runAlertDetectors();
    expect(call("AI_ERROR_SPIKE")).toMatchObject({ severity: "WARN", dedupeKey: "AI_ERROR_SPIKE", detail: { failed: 10 } });

    raiseAlert.mockClear();
    ({ runAlertDetectors } = await load({ failed: 30 }));
    await runAlertDetectors();
    expect(call("AI_ERROR_SPIKE").severity).toBe("CRITICAL");
  });

  it("AI_COST_SPIKE: ถึงเกณฑ์ = WARN, 2 เท่า = CRITICAL", async () => {
    let { runAlertDetectors } = await load({ cost: 20 });
    await runAlertDetectors();
    expect(call("AI_COST_SPIKE").severity).toBe("WARN");

    raiseAlert.mockClear();
    ({ runAlertDetectors } = await load({ cost: 40.5 }));
    await runAlertDetectors();
    expect(call("AI_COST_SPIKE")).toMatchObject({ severity: "CRITICAL", detail: { cost: 40.5, limit: 20 } });
  });

  it("ai_cost_per_day = 0 → ปิดการตรวจต้นทุน (ไม่ query aggregate)", async () => {
    config = { ...baseConfig, ai_cost_per_day: 0 };
    const { prisma, runAlertDetectors } = await load({ cost: 9999 });
    await runAlertDetectors();
    expect(types()).not.toContain("AI_COST_SPIKE");
    expect(prisma.tryOnLog.aggregate).not.toHaveBeenCalled();
  });

  it("นับเฉพาะ FAILED ในช่วง 1 ชม. และรวมต้นทุนช่วง 24 ชม.", async () => {
    const { prisma, runAlertDetectors } = await load({});
    const before = Date.now();
    await runAlertDetectors();
    const failedWhere = prisma.tryOnLog.count.mock.calls[0][0].where;
    expect(failedWhere.status).toBe("FAILED");
    expect(before - failedWhere.created_at.gte.getTime()).toBeGreaterThan(3_590_000);
    expect(before - failedWhere.created_at.gte.getTime()).toBeLessThan(3_700_000);
    const costWhere = prisma.tryOnLog.aggregate.mock.calls[0][0].where;
    expect(before - costWhere.created_at.gte.getTime()).toBeGreaterThan(86_300_000);
  });

  it("ปิดระบบแจ้งเตือน → ไม่ query DB และไม่ raise", async () => {
    config = { ...baseConfig, enabled: false };
    const { prisma, runAlertDetectors } = await load({ failed: 999, cost: 999 });
    await runAlertDetectors();
    expect(raiseAlert).not.toHaveBeenCalled();
    expect(prisma.tryOnLog.count).not.toHaveBeenCalled();
  });

  it("DB error → ไม่ throw", async () => {
    const { prisma, runAlertDetectors } = await load({});
    prisma.tryOnLog.count.mockRejectedValue(new Error("db down"));
    await expect(runAlertDetectors()).resolves.toBeUndefined();
  });
});
