/** ดึงข้อความ error จาก axios response (รูปแบบ { error } หรือ { message }) */
export const getApiError = (err: unknown, fallback: string): string => {
  if (err && typeof err === "object" && "response" in err) {
    const response = (
      err as {
        response?: { data?: { error?: string; message?: string } };
      }
    ).response;

    return response?.data?.error ?? response?.data?.message ?? fallback;
  }

  return fallback;
};
