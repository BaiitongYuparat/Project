import { Request, Response } from "express";
import {
  getAlertConfig,
  saveAlertConfig,
  listAlerts,
  getAlertSummary,
  updateAlertStatus,
} from "../services/alertService";

const q = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export const getAlerts = async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));
    return res.json(
      await listAlerts({
        status: q(req.query.status),
        type: q(req.query.type),
        severity: q(req.query.severity),
        page,
        pageSize,
      })
    );
  } catch (err) {
    console.error("getAlerts error:", err);
    return res.status(500).json({ message: "Failed to load alerts" });
  }
};

export const getAlertsSummary = async (_req: Request, res: Response) => {
  try {
    return res.json(await getAlertSummary());
  } catch (err) {
    console.error("getAlertsSummary error:", err);
    return res.status(500).json({ message: "Failed to load alert summary" });
  }
};

export const patchAlertStatus = async (req: Request, res: Response) => {
  const status = req.body?.status;
  if (status !== "RESOLVED") {
    return res.status(400).json({ message: "status must be RESOLVED" });
  }
  try {
    return res.json({ alert: await updateAlertStatus(String(req.params.id), status, req.admin!.id) });
  } catch (err) {
    if ((err as { code?: string }).code === "P2025") {
      return res.status(404).json({ message: "Alert not found" });
    }
    console.error("patchAlertStatus error:", err);
    return res.status(500).json({ message: "Failed to update alert" });
  }
};

export const getAlertConfigAdmin = async (_req: Request, res: Response) => {
  try {
    return res.json(await getAlertConfig());
  } catch (err) {
    console.error("getAlertConfig error:", err);
    return res.status(500).json({ message: "Failed to load config" });
  }
};

export const updateAlertConfigAdmin = async (req: Request, res: Response) => {
  try {
    return res.json(await saveAlertConfig(req.body ?? {}, req.admin!.id));
  } catch (err) {
    console.error("updateAlertConfig error:", err);
    return res.status(500).json({ message: "Failed to save config" });
  }
};
