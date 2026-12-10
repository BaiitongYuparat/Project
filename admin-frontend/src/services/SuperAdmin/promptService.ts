import api from "../api";
import type {
  AIPrompt,
  AIPromptDraftPayload,
  AIPromptTestPayload,
  AIPromptTestResult,
  AIPromptVersion,
  PublishPromptResult,
} from "../../types/prompt";

const baseUrl = "/admin/ai-prompts";

// รายการ prompt ทั้งหมด (ทุกฟีเจอร์ AI)
export async function getAIPrompts(): Promise<AIPrompt[]> {
  const response = await api.get<AIPrompt[]>(baseUrl);
  return response.data;
}

export async function getAIPrompt(id: string): Promise<AIPrompt> {
  const response = await api.get<AIPrompt>(`${baseUrl}/${id}`);
  return response.data;
}

// บันทึกฉบับร่าง — ยังไม่กระทบ AI ที่ใช้งานจริง
export async function saveAIPromptDraft(
  id: string,
  payload: AIPromptDraftPayload
): Promise<AIPrompt> {
  const response = await api.put<AIPrompt>(`${baseUrl}/${id}/draft`, payload);
  return response.data;
}

// ลบฉบับร่าง = ทิ้งการแก้ไขที่ยังไม่เผยแพร่ (กลับไปเท่ากับเวอร์ชันที่ใช้งานอยู่ / ค่าเริ่มต้นถ้ายังไม่เคยเผยแพร่)
export async function discardAIPromptDraft(id: string): Promise<AIPrompt> {
  const response = await api.delete<AIPrompt>(`${baseUrl}/${id}/draft`);
  return response.data;
}

// เผยแพร่ — snapshot เป็นเวอร์ชันใหม่และมีผลกับ AI ทันที
export async function publishAIPrompt(
  id: string,
  changeNote: string
): Promise<PublishPromptResult> {
  const response = await api.post<PublishPromptResult>(
    `${baseUrl}/${id}/publish`,
    { change_note: changeNote }
  );
  return response.data;
}

export async function getAIPromptVersions(
  id: string
): Promise<AIPromptVersion[]> {
  const response = await api.get<AIPromptVersion[]>(
    `${baseUrl}/${id}/versions`
  );
  return response.data;
}

// ย้อนกลับเวอร์ชันเก่า = โหลด snapshot ลงฉบับร่าง (ยังไม่ publish)
export async function restoreAIPromptVersion(
  id: string,
  versionId: string
): Promise<AIPrompt> {
  const response = await api.post<AIPrompt>(
    `${baseUrl}/${id}/versions/${versionId}/restore`
  );
  return response.data;
}

// เลือกเวอร์ชันที่ AI ใช้งานจริง — มีผลทันที (ไม่แตะฉบับร่าง)
export async function activateAIPromptVersion(
  id: string,
  versionId: string
): Promise<AIPrompt> {
  const response = await api.post<AIPrompt>(
    `${baseUrl}/${id}/versions/${versionId}/activate`
  );
  return response.data;
}

// ทดสอบ prompt กับ AI จริง — ส่ง draft จากฟอร์มได้ (ไม่บันทึก DB)
export async function testAIPrompt(
  id: string,
  payload: AIPromptTestPayload
): Promise<AIPromptTestResult> {
  const formData = new FormData();
  formData.append(
    "payload",
    JSON.stringify({ ...payload.draft, values: payload.values })
  );

  for (const [variableName, file] of Object.entries(payload.files)) {
    formData.append(variableName, file);
  }

  const response = await api.post<AIPromptTestResult>(
    `${baseUrl}/${id}/test`,
    formData
  );
  return response.data;
}
