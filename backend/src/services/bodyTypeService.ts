import { ai } from "../../lib/gemini";
import {
    getPublishedPrompt,
    renderPromptTemplate,
} from "./aiPromptRuntime";

interface BodyMeasurements {
    height: number;
    weight: number;
    chest: number;
    waist: number;
    hips: number;
    gender: "MALE" | "FEMALE";
}

export const analyzeBodyType = async (
    measurements: BodyMeasurements
): Promise<{ body_type: string; description: string }> => {
    const { height, weight, chest, waist, hips, gender } = measurements;

    // prompt มาจาก DB (Super Admin แก้ไขได้) — fallback ค่าเริ่มต้นใน aiPromptDefaults
    const runtime = await getPublishedPrompt("BODY_TYPE_ANALYSIS");
    const rendered = renderPromptTemplate(runtime.user_prompt_template, {
        height: String(height),
        weight: String(weight),
        chest: String(chest),
        waist: String(waist),
        hips: String(hips),
        gender,
    });
    const promptText = runtime.system_prompt.trim()
        ? `${runtime.system_prompt.trim()}\n\n${rendered}`
        : rendered;

    const response = await ai.models.generateContent({
        model: runtime.model,
        contents: [{ text: promptText }],
        config: {
            responseMimeType: "application/json",
            temperature: runtime.temperature,
            maxOutputTokens: runtime.max_output_tokens,
            ...(runtime.response_schema
                ? { responseSchema: runtime.response_schema }
                : {}),
        } as never,
    });

    const result = JSON.parse(response.text ?? "{}");
    return {
        body_type: result.body_type as string,
        description: result.description as string,
    };
};
