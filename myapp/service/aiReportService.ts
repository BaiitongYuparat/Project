import api from "./api";

// หัวข้อคงที่ — ผู้ใช้แจ้งได้เฉพาะเรื่องภาพที่ AI สร้างผิดพลาด
export const AI_REPORT_TITLE = "ภาพที่ AI สร้างผิดพลาด";

/** ยื่นรายงานปัญหาภาพที่ AI สร้างผิด — อนุมัติแล้วคืนโควตา gen รูปของภาพนี้ */
export async function submitAiReport(data: {
  message: string;
  page_url?: string;
  try_on_log_id?: string;
}): Promise<void> {
  const form = new FormData();
  form.append("category", "TRY_ON");
  form.append("title", AI_REPORT_TITLE);
  form.append("message", data.message);
  if (data.page_url) form.append("page_url", data.page_url);
  if (data.try_on_log_id) form.append("try_on_log_id", data.try_on_log_id);

  await api.post("/ai-reports", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}
