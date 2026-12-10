import { GetObjectCommand } from "@aws-sdk/client-s3";
import { ai } from "../../lib/gemini";
import { s3 } from "../middlewares/upload";
import {
    getPublishedPrompt,
    renderPromptTemplate,
} from "./aiPromptRuntime";

export const checkBodyImage = async (
    key: string,
    mimeType: string,
    angle: string
): Promise<{ status: "APPROVED" | "REJECTED"; reason: string }> => {
    const obj = await s3.send(
        new GetObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET_NAME!,
            Key: key,
        })
    );
    const bytes = await obj.Body!.transformToByteArray();
    const data = Buffer.from(bytes).toString("base64");

    // prompt มาจาก DB (Super Admin แก้ไขได้) — fallback ค่าเริ่มต้นใน aiPromptDefaults
    const runtime = await getPublishedPrompt("BODY_IMAGE_QUALITY");
    const rendered = renderPromptTemplate(runtime.user_prompt_template, {
        angle: angle.toUpperCase(),
    });
    const prompt = runtime.system_prompt.trim()
        ? `${runtime.system_prompt.trim()}\n\n${rendered}`
        : rendered;

    const response = await ai.models.generateContent({
        model: runtime.model,
        contents: [
            { inlineData: { mimeType, data } },
            { text: prompt },
        ],
        config: {
            responseMimeType: "application/json",
            temperature: runtime.temperature,
            maxOutputTokens: runtime.max_output_tokens,
            ...(runtime.response_schema
                ? { responseSchema: runtime.response_schema }
                : {}),
        } as never,
    });

    const r = JSON.parse(response.text ?? "{}");

    const angleRules: Record<string, boolean> = {
        front:
            r.face_visible         === true &&
            r.both_eyes_visible    === true &&
            r.nose_points_to       === "toward_camera" &&
            r.both_shoulders_equal === true,
        back:
            r.face_visible         === false &&
            r.back_of_head_visible === true  &&
            r.nose_points_to       === "away_from_camera",
        left:
            r.face_visible      === true  &&
            r.both_eyes_visible === false &&
            r.nose_points_to    === "left",
        right:
            r.face_visible      === true  &&
            r.both_eyes_visible === false &&
            r.nose_points_to    === "right",
    };

    const angleCorrect    = angleRules[angle] ?? false;
    const fullBodyVisible = r.head_in_frame === true && r.feet_in_frame === true;

    const passed =
        r.is_real_person       === true &&
        r.is_standing_straight === true &&
        r.no_pose              === true &&
        r.clear_enough         === true &&
        fullBodyVisible                 &&
        angleCorrect;

    if (!passed) {
        const failReasons: string[] = [];

        if (!r.is_real_person)
            failReasons.push("ไม่พบบุคคลในภาพ กรุณาถ่ายรูปที่มีคุณอยู่ในภาพ");
        if (!r.is_standing_straight)
            failReasons.push("กรุณายืนตัวตรงและมองตรงไปข้างหน้า");
        if (!r.no_pose)
            failReasons.push("กรุณาวางแขนแนบลำตัวตามธรรมชาติ ไม่ต้องโพสท่าพิเศษ");
        if (!r.clear_enough)
            failReasons.push("ภาพมืดเกินไปหรือไม่ค่อยชัด กรุณาถ่ายใหม่ในที่ที่มีแสงสว่างเพียงพอ ภาพไม่เบลอ");
        if (!fullBodyVisible) {
            if (!r.head_in_frame)
                failReasons.push("กรุณาถ่ายให้เห็นศีรษะครบในภาพ");
            if (!r.feet_in_frame)
                failReasons.push("กรุณาถ่ายให้เห็นเท้าครบในภาพ");
        }
        if (!angleCorrect) {
            const expected: Record<string, string> = {
                front: "กรุณาหันหน้าตรงเข้าหากล้อง ให้เห็นใบหน้าและไหล่ทั้งสองข้างชัดเจน",
                back:  "กรุณาหันหลังให้กล้อง โดยไม่หันมามองกล้อง",
                left:  "กรุณาหันด้านซ้ายของร่างกายเข้าหากล้อง",
                right: "กรุณาหันด้านขวาของร่างกายเข้าหากล้อง",
            };
            failReasons.push(expected[angle] ?? `กรุณาถ่ายรูปในมุม ${angle}`);
        }

        return {
            status: "REJECTED",
            reason: failReasons.join(" และ"),
        };
    }

    return {
        status: "APPROVED",
        reason: "ภาพผ่านการตรวจสอบทุกเงื่อนไข",
    };
};
