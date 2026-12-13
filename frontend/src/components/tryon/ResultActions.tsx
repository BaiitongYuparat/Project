import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";

import { downloadTryOnImage } from "../../services/tryonService";
import type { RootState } from "../../store/store";
import { openAiReport } from "../../store/uiSlice";

import Button from "../Button";

interface Props {
  /** id งาน try-on — ใช้ดึงไฟล์ผ่าน backend */
  jobId: string;
  url: string;
  /** ใช้ตั้งชื่อไฟล์ เช่น "พิม · หน้า" */
  label?: string;
  /** ภาพนี้เคยถูกรายงานแล้ว → ซ่อนปุ่มรายงาน */
  reported?: boolean;
  /** false = รายงานไม่ได้ (ภาพวันก่อน/จาก cache) → ซ่อนปุ่ม; ไม่ส่ง = แสดงปุ่ม */
  reportable?: boolean;
}

const fileName = (label?: string) =>
  `tryon-${(label ?? "result").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}.png`;

export default function ResultActions({ jobId, url, label, reported, reportable }: Props) {
  const dispatch = useDispatch();
  const reportedNow = useSelector((state: RootState) => state.ui.reportedTryOnIds.includes(jobId));
  const alreadyReported = reported === true || reportedNow;
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [message, setMessage] = useState("");

  const download = async () => {
    setBusy("download");
    setMessage("");
    try {
      const objectUrl = URL.createObjectURL(await downloadTryOnImage(jobId));
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = fileName(label);
      a.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setMessage("บันทึกภาพลงเครื่องแล้ว");
    } catch (err) {
      console.error("Download failed:", err);
      setMessage("ดาวน์โหลดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    setBusy("share");
    setMessage("");
    try {
      const title = "ภาพลองเสื้อผ้า";
      if (navigator.share) {
        try {
          const file = new File([await downloadTryOnImage(jobId)], fileName(label), { type: "image/png" });
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], title });
            return;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          // อ่านไฟล์ไม่ได้ → แชร์เป็นลิงก์แทน
        }
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage("คัดลอกลิงก์ภาพแล้ว");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      console.error("Share failed:", err);
      setMessage("แชร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setBusy(null);
    }
  };


  return (
    <div className="mt-4">
      <div className="flex flex-col gap-2 min-[400px]:flex-row min-[400px]:gap-3">
        <Button
          variant="outline"
          size="lg"
          className="w-full min-[400px]:min-w-0 min-[400px]:flex-1"
          onClick={download}
          disabled={busy !== null}
        >
          {busy === "download" ? (
            "กำลังบันทึก..."
          ) : (
            <>
              <span className="min-[400px]:hidden">ดาวน์โหลดภาพ</span>
              <span className="hidden min-[400px]:inline">ดาวน์โหลด / บันทึกภาพ</span>
            </>
          )}
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="w-full min-[400px]:min-w-0 min-[400px]:flex-1"
          onClick={share}
          disabled={busy !== null}
        >
          {busy === "share" ? "กำลังแชร์..." : "แชร์"}
        </Button>
      </div>
      {alreadyReported ? (
        <p className="mt-3 text-center text-sm text-[#8A7F72]">ภาพนี้ถูกรายงานแล้ว</p>
      ) : reportable === false ? null : (
        <button
          type="button"
          onClick={() => dispatch(openAiReport(jobId))}
          className="mt-3 block w-full text-center text-sm text-[#8A7F72] underline underline-offset-2 hover:text-secondary"
        >
          ภาพผิดพลาด/ไม่สมส่วน? รายงานภาพนี้เพื่อขอโควตาคืน
        </button>
      )}
      {message && (
        <p role="status" className="mt-2 text-center text-sm text-[#8A7F72]">
          {message}
        </p>
      )}
    </div>
  );
}
