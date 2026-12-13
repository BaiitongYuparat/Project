import api from "../api";
import type {
  AlertConfig,
  AlertList,
  AlertSeverity,
  AlertStatus,
  AlertSummary,
  SystemAlert,
} from "../../types/alert";

const baseUrl = "/admin/alerts";

// ค่าเริ่มต้นของเกณฑ์ — ต้องตรงกับ DEFAULT_ALERT_CONFIG ใน backend/src/services/alertService.ts
export const DEFAULT_ALERT_CONFIG: AlertConfig = {
  enabled: true,
  flood_per_min: 120,
  auth_fail_per_5min: 10,
  ai_fail_per_hour: 10,
  ai_cost_per_day: 20,
};

export async function getAlerts(params: {
  status?: AlertStatus | "ALL";
  severity?: AlertSeverity | "ALL";
  type?: string;
  page?: number;
  pageSize?: number;
}): Promise<AlertList> {
  const query: Record<string, string | number> = {};
  if (params.status && params.status !== "ALL") query.status = params.status;
  if (params.severity && params.severity !== "ALL") query.severity = params.severity;
  if (params.type) query.type = params.type;
  if (params.page) query.page = params.page;
  if (params.pageSize) query.pageSize = params.pageSize;
  const { data } = await api.get<AlertList>(baseUrl, { params: query });
  return data;
}

export async function getAlertSummary(): Promise<AlertSummary> {
  const { data } = await api.get<AlertSummary>(`${baseUrl}/summary`);
  return data;
}

export async function updateAlertStatus(
  id: string,
  status: "RESOLVED"
): Promise<SystemAlert> {
  const { data } = await api.patch<{ alert: SystemAlert }>(`${baseUrl}/${id}`, { status });
  return data.alert;
}

export async function getAlertConfig(): Promise<AlertConfig> {
  const { data } = await api.get<AlertConfig>(`${baseUrl}/config`);
  return data;
}

export async function saveAlertConfig(input: AlertConfig): Promise<AlertConfig> {
  const { data } = await api.put<AlertConfig>(`${baseUrl}/config`, input);
  return data;
}
