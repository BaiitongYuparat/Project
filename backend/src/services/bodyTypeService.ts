import { ai } from "../../lib/gemini";
import {
    composePromptText,
    getPublishedPrompt,
    jsonGenerationConfig,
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
    const promptText = composePromptText(runtime, {
        height: String(height),
        weight: String(weight),
        chest: String(chest),
        waist: String(waist),
        hips: String(hips),
        gender,
    });

    const response = await ai.models.generateContent({
        model: runtime.model,
        contents: [{ text: promptText }],
        config: jsonGenerationConfig(runtime),
    });

    const result = JSON.parse(response.text ?? "{}");
    return {
        body_type: result.body_type as string,
        description: result.description as string,
    };
};
