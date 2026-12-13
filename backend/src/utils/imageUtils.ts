import { GetObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { s3 } from "../middlewares/upload";  // แก้ path

export const loadImageBuffer = async (key: string): Promise<Buffer> => {
    const obj = await s3.send(new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME!,
        Key: key,
    }));
    const bytes = await obj.Body!.transformToByteArray();
    return Buffer.from(bytes);
};

export const loadImageBase64 = async (key: string): Promise<string> =>
    (await loadImageBuffer(key)).toString("base64");

/** ขนาดด้านยาวสูงสุดของรูปที่ส่งให้ AI — พอให้ดูทรง/ลาย/สี และประหยัด RAM + token */
export const AI_IMAGE_MAX_SIDE = 512;

/**
 * ย่อรูปก่อนส่งให้ AI → JPEG ด้านยาว ≤ AI_IMAGE_MAX_SIDE (ไม่ขยายรูปเล็ก, หมุนตาม EXIF)
 * ย่อไม่ได้ (ไฟล์เสีย/ชนิดแปลก) → ส่งรูปเดิมพร้อม mimeType เดิม
 */
export const shrinkForAi = async (buffer: Buffer, mimeType: string) => {
    try {
        const output = await sharp(buffer)
            .rotate()
            .resize({ width: AI_IMAGE_MAX_SIDE, height: AI_IMAGE_MAX_SIDE, fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: 80 })
            .toBuffer();
        return { data: output.toString("base64"), mimeType: "image/jpeg" };
    } catch {
        return { data: buffer.toString("base64"), mimeType };
    }
};

const MIME_BY_EXTENSION: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
};

/** ชนิดไฟล์รูปจากนามสกุลของ s3 key — ไม่รองรับคืน undefined */
export const imageMimeFromKey = (key: string): string | undefined => {
    const extension = key.split(".").pop()?.toLowerCase();
    return extension ? MIME_BY_EXTENSION[extension] : undefined;
};
