import { describe, it, expect, vi, beforeEach } from "vitest";

// alertService เก็บ config cache ไว้ในโมดูล — โหลดโมดูลใหม่ทุกเทสต์เพื่อไม่ให้ cache รั่ว
// (หลัง resetModules ต้อง import prisma ที่ mock ใหม่ด้วย ไม่ใช่ตัวเดียวกับ tests/setup.ts)
const load = async () => {
  vi.resetModules();
  const { prisma } = await import("../../lib/prisma");
  const svc = await import("../../src/services/alertService");
  return { prisma: prisma as any, svc };
};

const input = {
  type: "API_FLOOD" as const,
  severity: "WARN" as const,
  title: "t",
  dedupeKey: "API_FLOOD:ip:1.1.1.1",
  detail: { ip: "1.1.1.1" },
};

describe("alert config", () => {
  it("ไม่มี row → ใช้ค่าเริ่มต้น", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue(null);
    expect(await svc.getAlertConfig()).toEqual(svc.DEFAULT_ALERT_CONFIG);
  });

  it("ค่าที่เก็บไว้ทับค่าเริ่มต้น และค่าที่ไม่ถูกต้องถูกข้าม", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue({
      value: { flood_per_min: 50, auth_fail_per_5min: -3, ai_fail_per_hour: 1.5, enabled: false },
    });
    const cfg = await svc.getAlertConfig();
    expect(cfg.flood_per_min).toBe(50);
    expect(cfg.auth_fail_per_5min).toBe(svc.DEFAULT_ALERT_CONFIG.auth_fail_per_5min);
    expect(cfg.ai_fail_per_hour).toBe(svc.DEFAULT_ALERT_CONFIG.ai_fail_per_hour);
    expect(cfg.enabled).toBe(false);
  });

  it("saveAlertConfig: รับ ai_cost_per_day = 0 (ปิด) แต่ไม่รับ 0 ของฟิลด์อื่น", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue(null);
    prisma.aiConfig.upsert.mockResolvedValue({});
    const saved = await svc.saveAlertConfig({ ai_cost_per_day: 0, flood_per_min: 0, ai_fail_per_hour: "7" }, "admin-1");
    expect(saved.ai_cost_per_day).toBe(0);
    expect(saved.flood_per_min).toBe(svc.DEFAULT_ALERT_CONFIG.flood_per_min);
    expect(saved.ai_fail_per_hour).toBe(7);
    expect(prisma.aiConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: "alerts" }, update: { value: saved, updated_by: "admin-1" } })
    );
  });

  it("saveAlertConfig แล้ว getAlertConfig เห็นค่าใหม่ทันที (อัปเดต cache)", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue(null);
    prisma.aiConfig.upsert.mockResolvedValue({});
    await svc.saveAlertConfig({ flood_per_min: 9 }, "a");
    expect((await svc.getAlertConfig()).flood_per_min).toBe(9);
    expect(prisma.aiConfig.findUnique).toHaveBeenCalledTimes(1);
  });
});

describe("raiseAlert", () => {
  beforeEach(() => vi.useRealTimers());

  it("ไม่มีของเดิม → สร้างแถวใหม่", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue(null);
    prisma.systemAlert.findFirst.mockResolvedValue(null);
    await svc.raiseAlert(input);
    expect(prisma.systemAlert.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "API_FLOOD", severity: "WARN", dedupe_key: input.dedupeKey }),
    });
    expect(prisma.systemAlert.update).not.toHaveBeenCalled();
  });

  it("มีของเดิมที่ยังไม่ RESOLVED → เพิ่ม count, กลับเป็น NEW, ล้างผู้จัดการ", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue(null);
    prisma.systemAlert.findFirst.mockResolvedValue({ id: "al1" });
    await svc.raiseAlert({ ...input, severity: "CRITICAL" });
    expect(prisma.systemAlert.create).not.toHaveBeenCalled();
    expect(prisma.systemAlert.update).toHaveBeenCalledWith({
      where: { id: "al1" },
      data: expect.objectContaining({
        count: { increment: 1 },
        status: "NEW",
        severity: "CRITICAL",
        handled_by: null,
        handled_at: null,
      }),
    });
    const where = prisma.systemAlert.findFirst.mock.calls[0][0].where;
    expect(where.dedupe_key).toBe(input.dedupeKey);
    expect(where.status).toEqual({ not: "RESOLVED" });
    expect(where.last_seen_at.gte).toBeInstanceOf(Date);
  });

  it("ปิดระบบแจ้งเตือน → ไม่แตะตาราง alert", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue({ value: { enabled: false } });
    await svc.raiseAlert(input);
    expect(prisma.systemAlert.findFirst).not.toHaveBeenCalled();
    expect(prisma.systemAlert.create).not.toHaveBeenCalled();
  });

  it("DB error → กลืน error ไม่ throw (ไม่ทำให้ request หลักพัง)", async () => {
    const { prisma, svc } = await load();
    prisma.aiConfig.findUnique.mockResolvedValue(null);
    prisma.systemAlert.findFirst.mockRejectedValue(new Error("db down"));
    await expect(svc.raiseAlert(input)).resolves.toBeUndefined();
  });
});

describe("list / summary / update", () => {
  it("listAlerts: กรองเฉพาะค่าที่ถูกต้อง และแบ่งหน้า", async () => {
    const { prisma, svc } = await load();
    prisma.systemAlert.findMany.mockResolvedValue([]);
    prisma.systemAlert.count.mockResolvedValue(0);
    await svc.listAlerts({ status: "BOGUS", severity: "CRITICAL", type: "API_FLOOD", page: 3, pageSize: 20 });
    expect(prisma.systemAlert.findMany).toHaveBeenCalledWith({
      where: { severity: "CRITICAL", type: "API_FLOOD" },
      orderBy: { last_seen_at: "desc" },
      skip: 40,
      take: 20,
    });
  });

  it("getAlertSummary: รวมเฉพาะสถานะ NEW แยกตามระดับ", async () => {
    const { prisma, svc } = await load();
    prisma.systemAlert.groupBy.mockResolvedValue([
      { severity: "WARN", _count: { _all: 3 } },
      { severity: "CRITICAL", _count: { _all: 2 } },
    ]);
    expect(await svc.getAlertSummary()).toEqual({
      new_total: 5,
      by_severity: { INFO: 0, WARN: 3, CRITICAL: 2 },
    });
    expect(prisma.systemAlert.groupBy.mock.calls[0][0].where).toEqual({ status: "NEW" });
  });

  it("updateAlertStatus: บันทึกผู้จัดการและเวลา", async () => {
    const { prisma, svc } = await load();
    prisma.systemAlert.update.mockResolvedValue({});
    await svc.updateAlertStatus("al1", "RESOLVED", "admin-9");
    expect(prisma.systemAlert.update).toHaveBeenCalledWith({
      where: { id: "al1" },
      data: { status: "RESOLVED", handled_by: "admin-9", handled_at: expect.any(Date) },
    });
  });
});
