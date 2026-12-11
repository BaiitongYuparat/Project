import api from "../api";

export type TryOnRateLimitConfig = {
  limit_enabled: boolean;
  daily_limit: number;
  max_pending: number;
};

export const DAILY_LIMIT_MAX = 1000;
export const MAX_PENDING_MAX = 20;

const url = "/admin/ai-config/tryon";

// ค่า rate limit ของการ gen รูป (ฟิลด์อื่นของ config เช่น provider/prompt ไม่แตะ)
export async function getTryOnRateLimit(): Promise<TryOnRateLimitConfig> {
  const { data } = await api.get<TryOnRateLimitConfig>(url);
  return {
    limit_enabled: data.limit_enabled,
    daily_limit: data.daily_limit,
    max_pending: data.max_pending,
  };
}

export async function saveTryOnRateLimit(
  input: TryOnRateLimitConfig
): Promise<TryOnRateLimitConfig> {
  const { data } = await api.put<TryOnRateLimitConfig>(url, input);
  return {
    limit_enabled: data.limit_enabled,
    daily_limit: data.daily_limit,
    max_pending: data.max_pending,
  };
}
