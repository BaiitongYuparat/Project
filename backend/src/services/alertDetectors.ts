import { prisma } from "../../lib/prisma";
import { getAlertConfig, raiseAlert } from "./alertService";

// ตัวตรวจจับแบบรันเป็นรอบ (อ่านจาก DB) — AI error / ต้นทุนพุ่ง
const HOUR = 3_600_000;

export const runAlertDetectors = async (): Promise<void> => {
  try {
    const cfg = await getAlertConfig();
    if (!cfg.enabled) return;
    const now = Date.now();

    const failed = await prisma.tryOnLog.count({
      where: { status: "FAILED", created_at: { gte: new Date(now - HOUR) } },
    });
    if (failed >= cfg.ai_fail_per_hour) {
      await raiseAlert({
        type: "AI_ERROR_SPIKE",
        severity: failed >= cfg.ai_fail_per_hour * 3 ? "CRITICAL" : "WARN",
        title: `Try-on ล้มเหลว ${failed} ครั้งในชั่วโมงที่ผ่านมา`,
        dedupeKey: "AI_ERROR_SPIKE",
        detail: { failed, window_sec: 3600 },
      });
    }

    if (cfg.ai_cost_per_day > 0) {
      const agg = await prisma.tryOnLog.aggregate({
        _sum: { cost: true },
        where: { created_at: { gte: new Date(now - 24 * HOUR) } },
      });
      const cost = Number(agg._sum.cost ?? 0);
      if (cost >= cfg.ai_cost_per_day) {
        await raiseAlert({
          type: "AI_COST_SPIKE",
          severity: cost >= cfg.ai_cost_per_day * 2 ? "CRITICAL" : "WARN",
          title: `ต้นทุน AI 24 ชม. ล่าสุดสูง (${cost.toFixed(2)})`,
          dedupeKey: "AI_COST_SPIKE",
          detail: { cost: Number(cost.toFixed(4)), limit: cfg.ai_cost_per_day, window_sec: 86400 },
        });
      }
    }
  } catch (err) {
    console.error("runAlertDetectors error:", err);
  }
};

export const startAlertDetectors = (intervalMs = 5 * 60_000) => {
  setInterval(() => void runAlertDetectors(), intervalMs).unref();
};
