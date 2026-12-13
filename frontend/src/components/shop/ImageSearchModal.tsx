import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";

import { useModalDismiss } from "../../hooks/useModalDismiss";
import CameraCapture from "./CameraCapture";
import { canUseLiveCamera, IMAGE_MIME_TYPES, isTouchDevice } from "./cameraSupport";

const MAX_BYTES = 10 * 1024 * 1024;
// ต้องตรงกับ duration ของ transition ด้านล่าง
const ANIMATION_MS = 220;

type ImageSearchModalProps = {
  open: boolean;
  onClose: () => void;
  /** ไฟล์ที่ผ่านเงื่อนไข — files[0] ใช้ค้นหา ที่เหลือเก็บไว้ */
  onSelect: (files: File[]) => void;
};

/** ตรวจไฟล์: JPG / PNG / WebP และไม่เกิน 10 MB — ผิดข้อไหนคืนข้อความสั้น */
const validateImageFiles =(files: File[]): string | null => {
  if (files.length === 0) return "ไม่พบไฟล์รูป";
  if (files.some((file) => !IMAGE_MIME_TYPES.includes(file.type))) {
    return "รับเฉพาะไฟล์ JPG, PNG หรือ WebP";
  }
  if (files.some((file) => file.size > MAX_BYTES)) {
    return "แต่ละรูปต้องมีขนาดไม่เกิน 10 MB";
  }
  return null;
};

/** ไอคอนกรอบรูป: วงเล็บมุม 4 มุม (ไม่แตะกรอบ) + กรอบรูปตรงกลางที่มีวงกลมและเส้นภูเขา */
function ImageFrameIcon() {
  return (
    <svg
      viewBox="0 0 74 74"
      width={74}
      height={74}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {/* วงเล็บมุม */}
      <path d="M6 18V8a2 2 0 0 1 2-2h10" />
      <path d="M56 6h10a2 2 0 0 1 2 2v10" />
      <path d="M68 56v10a2 2 0 0 1-2 2H56" />
      <path d="M18 68H8a2 2 0 0 1-2-2V56" />
      {/* กรอบรูป — เว้นจากวงเล็บมุมรอบด้าน */}
      <rect x={19} y={22} width={36} height={30} rx={3} />
      <circle cx={27.5} cy={30.5} r={3} />
      <path d="M19 47l10-9 7 6 6-5 13 11" />
    </svg>
  );
}

/** กล่องอัปโหลดรูปสำหรับค้นหาด้วยรูป — ซ้อนกลางจอ ไม่เปลี่ยนหน้า */
export default function ImageSearchModal({ open, onClose, onSelect }: ImageSearchModalProps) {
  // mounted = อยู่ใน DOM, shown = อยู่ในสถานะแสดง (ใช้คุม transition เข้า/ออก)
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // upload = หน้าอัปโหลดปกติ, camera = ภาพสดจากกล้อง (สลับในกล่องเดิม)
  const [mode, setMode] = useState<"upload" | "camera">("upload");

  // ปุ่มเปิดกล้อง: มีภาพสด (https/localhost + getUserMedia) → โหมดกล้องในกล่อง
  // ไม่มีภาพสดแต่เป็นมือถือ → ใช้แอปกล้องของระบบ (<input capture>) / นอกนั้นซ่อนปุ่ม
  const [liveCamera] = useState(canUseLiveCamera);
  const [touchDevice] = useState(isTouchDevice);
  const showCameraButton = liveCamera || touchDevice;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  // dragenter/dragleave ยิงซ้ำตอนผ่าน element ลูก — นับชั้นไว้ ไม่ให้ขอบกะพริบ
  const dragDepth = useRef(0);

  // open เปลี่ยน → ปรับ state ระหว่าง render (ไม่ setState ใน effect)
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setMounted(true);
    setShown(false);
    // ปิดกล่อง → ออกจากโหมดกล้อง (CameraCapture ปิดสตรีมเองเมื่อ active = false / unmount)
    if (!open) setMode("upload");
  }

  // เปิด: mount แล้วค่อยเลื่อนเป็น shown ในเฟรมถัดไป / ปิด: เล่น transition ออกแล้วค่อย unmount
  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(frame);
    }
    const timer = window.setTimeout(() => {
      setMounted(false);
      setError(null);
      setDragging(false);
      dragDepth.current = 0;
    }, ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  // ปิดด้วย Escape + ล็อกการเลื่อนหน้าข้างหลัง
  useModalDismiss(open, onClose);

  // ฟังก์ชันอัปโหลดตัวเดียว — ใช้ทั้งเลือกไฟล์, ลากวาง, แอปกล้องของระบบ และภาพจากโหมดกล้อง
  const handleFiles = useCallback(
    (list: FileList | File[] | null) => {
      const files = Array.from(list ?? []);
      if (files.length === 0) return;
      const problem = validateImageFiles(files);
      if (problem) {
        setError(problem);
        return;
      }
      setError(null);
      onSelect(files);
    },
    [onSelect],
  );

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files);
    // ล้างค่า เพื่อให้เลือกไฟล์เดิมซ้ำได้
    event.target.value = "";
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setDragging(true);
  };
  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };
  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    handleFiles(event.dataTransfer.files);
  };

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#241C16]/45 p-4 backdrop-blur-sm transition-opacity duration-[220ms] ease-out ${
        shown ? "opacity-100" : "opacity-0"
      }`}
      // กดพื้นที่มืดนอกกล่อง = ปิด
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-search-title"
        className={`relative w-full max-w-[640px] rounded-[22px] bg-white p-[18px] shadow-2xl shadow-[#241C16]/20 transition-all duration-[220ms] ease-out ${
          shown ? "translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-[0.97] opacity-0"
        }`}
      >
        {/* ปุ่มปิด — มุมขวาบนของกล่อง (ไม่อยู่ในพาเนล) */}
        <button
          type="button"
          aria-label="ปิด"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-transparent text-[#8A7465] transition hover:bg-[#3B2C25]/5 hover:text-[#3B2C25]"
        >
          <svg viewBox="0 0 16 16" width={14} height={14} stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden>
            <path d="M3 3l10 10M13 3L3 13" />
          </svg>
        </button>

        {mode === "camera" ? (
          // โหมดกล้อง — สลับเนื้อหาในกล่องเดิม ภาพที่ถ่ายส่งเข้า handleFiles ตัวเดียวกับการเลือกไฟล์
          <CameraCapture
            active={open}
            onCapture={(file) => handleFiles([file])}
            onBack={() => setMode("upload")}
            onUploadInstead={() => {
              setMode("upload");
              fileInputRef.current?.click();
            }}
          />
        ) : (
        /* พาเนล — คลิกที่ไหนก็ได้ = เลือกไฟล์, ลากไฟล์มาวางได้ */
        <div
          role="button"
          tabIndex={0}
          aria-describedby="image-search-hint"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center rounded-2xl border px-6 py-10 text-center outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[#AE5C35]/40 ${
            dragging
              ? "border-[#AE5C35] bg-[#F1E7DC]"
              : "border-transparent bg-[#F7F1E9] hover:bg-[#F1E7DC]"
          }`}
        >
          <h2
            id="image-search-title"
            className="m-0 text-[21px] font-medium leading-snug text-[#3B2C25]"
          >
            ค้นหาด้วยรูป
          </h2>
          <p className="mt-[5px] text-[14.5px] text-[#8A7465]">
            หาเสื้อผ้าที่หน้าตาใกล้เคียงที่สุด จากรูปที่คุณมี
          </p>

          <div className="mb-[18px] mt-[22px] text-[#AE5C35]">
            <ImageFrameIcon />
          </div>

          <p id="image-search-hint" className="text-[14.5px] text-[#3B2C25]">
            ลากรูปมาวางที่นี่{" "}
            <span className="text-[#AE5C35] underline decoration-1 underline-offset-[3px]">
              อัปโหลดรูป
            </span>
            {/* ไม่มีทางใช้กล้องได้จริง → ซ่อนปุ่ม ไม่แสดงปุ่มที่กดแล้วพัง */}
            {showCameraButton && (
              <>
                {" "}หรือ{" "}
                <button
                  type="button"
                  onClick={(event) => {
                    // กันไม่ให้คลิกทะลุไปเปิดหน้าต่างเลือกไฟล์ของพาเนล
                    event.stopPropagation();
                    setError(null);
                    if (liveCamera) setMode("camera");
                    // ทางสำรอง (มือถือที่ใช้ภาพสดไม่ได้): แอปกล้องของระบบ → ผลลัพธ์เข้า handleFiles เหมือนกัน
                    else cameraInputRef.current?.click();
                  }}
                  className="text-[#AE5C35] underline decoration-1 underline-offset-[3px]"
                >
                  เปิดกล้อง
                </button>
              </>
            )}
          </p>
        </div>
        )}

        {error && (
          <p role="alert" className="mt-3 text-center text-[13.5px] text-[#AE5C35]">
            {error}
          </p>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={IMAGE_MIME_TYPES.join(",")}
          multiple
          className="hidden"
          onChange={handleInputChange}
        />
        {/* ทางสำรอง: แอปกล้องของระบบบนมือถือ (capture) — ใช้เมื่อเบราว์เซอร์ให้ภาพสดไม่ได้ */}
        <input
          ref={cameraInputRef}
          type="file"
          accept={IMAGE_MIME_TYPES.join(",")}
          capture="environment"
          className="hidden"
          onChange={handleInputChange}
        />
      </div>
    </div>
  );
}
