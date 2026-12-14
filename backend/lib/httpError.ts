import type { Response } from "express";

/** error จาก service ที่รู้ status แล้ว — controller ส่ง { message } กลับตาม status นี้ */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** HttpError → ตอบตาม status; อย่างอื่น → log แล้วตอบ 500 */
export const sendServiceError = (res: Response, error: unknown, label: string) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ message: error.message });
  }
  console.error(`${label} failed:`, error);
  return res.status(500).json({ message: "Internal server error" });
};
