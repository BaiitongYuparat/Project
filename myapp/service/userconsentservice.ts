import { isAxiosError } from "axios";

import api from "./api";
import { requestConsent } from "./consentGate";

const URL_API = "/userconsent";

export type ConsentType = "body_data" | "photo_analysis";

export type UserConsent = {
    id: string;
    user_id: string;
    type: ConsentType;
    granted: boolean;
    granted_at: string;
    revoked_at: string | null;
}

export type ConsentInput = { type: ConsentType; granted: boolean };

export const getConsents = async (): Promise<UserConsent[]> => {
  const response = await api.get(URL_API);
  return response.data;
};

// ยินยอม ไม่ยินยอม 
export const setConsent = async (consents: ConsentInput[]): Promise<UserConsent[]> => {
  const response = await api.post(URL_API, { consents });
  return response.data;
};

/** เช็คความยินยอมก่อนทำงาน — ยังไม่ยินยอม (หรือเช็คไม่ได้) จะเปิด popup ให้ยินยอมก่อน */
export const ensureConsent = async (type: ConsentType): Promise<boolean> => {
  try {
    const consents = await getConsents();
    if (consents.some((c) => c.type === type && c.granted)) return true;
  } catch (error) {
    // session หมดอายุ/บัญชีถูกระงับ → interceptor จัดการแล้ว ไม่ต้องถามซ้อน
    const status = isAxiosError(error) ? error.response?.status : undefined;
    if (status === 401 || status === 403) return false;
  }
  return requestConsent(type);
};
