export type AlertSeverity = "INFO" | "WARN" | "CRITICAL";
// ACKNOWLEDGED เลิกใช้แล้ว (เหลือไว้รองรับแถวเก่าใน DB)
export type AlertStatus = "NEW" | "ACKNOWLEDGED" | "RESOLVED";
export type AlertType =
  | "API_FLOOD"
  | "AUTH_FAILURE"
  | "AI_ERROR_SPIKE"
  | "AI_COST_SPIKE"
  | "BRAND_STORE_URL_CHANGED";

export type SystemAlert = {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  detail: Record<string, unknown> | null;
  status: AlertStatus;
  count: number;
  first_seen_at: string;
  last_seen_at: string;
  handled_by: string | null;
  handled_at: string | null;
};

export type AlertList = {
  items: SystemAlert[];
  total: number;
  page: number;
  pageSize: number;
};

export type AlertSummary = {
  new_total: number;
  by_severity: Record<AlertSeverity, number>;
};

export type AlertConfig = {
  enabled: boolean;
  flood_per_min: number;
  auth_fail_per_5min: number;
  ai_fail_per_hour: number;
  ai_cost_per_day: number;
};
