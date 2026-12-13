import { useCallback, useEffect, useRef, useState } from "react";

type Facing = "environment" | "user";
type CameraError = "denied" | "notFound" | "busy" | "unknown";
type Status = "starting" | "live" | "frozen" | "error";

type CameraCaptureProps = {
  /** false = กล่องกำลังปิด → ปิดสตรีมทันที */
  active: boolean;
  /** ไฟล์ภาพที่ถ่ายแล้ว — ส่งเข้าฟังก์ชันอัปโหลดตัวเดียวกับการเลือกไฟล์ */
  onCapture: (file: File) => void;
  /** กลับไปหน้าอัปโหลดปกติ */
  onBack: () => void;
  /** ใช้กล้องไม่ได้ → อัปโหลดรูปแทน */
  onUploadInstead: () => void;
};

const MAX_LONG_SIDE = 2000;
const JPEG_QUALITY = 0.9;
// สลับแท็บไปนานเกินนี้ → ปิดกล้อง แล้วขอใหม่ตอนกลับมา
const HIDDEN_STOP_MS = 10_000;

const ERROR_TEXT: Record<CameraError, string> = {
  denied: "ไม่ได้รับอนุญาตให้ใช้กล้อง",
  notFound: "ไม่พบกล้องบนอุปกรณ์นี้",
  busy: "กล้องกำลังถูกใช้งานโดยแอปอื่น",
  unknown: "เปิดกล้องไม่สำเร็จ",
};

const toCameraError = (err: unknown): CameraError => {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError")
    return "notFound";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  return "unknown";
};

const stopStream = (stream: MediaStream | null) => {
  stream?.getTracks().forEach((track) => track.stop());
};

/** โหมดกล้องในกล่องค้นหาด้วยรูป — ภาพสด, ชัตเตอร์, สลับกล้อง, ถ่ายใหม่ / ใช้รูปนี้ */
export default function CameraCapture({ active, onCapture, onBack, onUploadInstead }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // คำขอล่าสุด — กันผลของคำขอเก่าที่ตอบช้ามาทับ
  const requestRef = useRef(0);

  const [status, setStatus] = useState<Status>("starting");
  const [error, setError] = useState<CameraError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  const [mirrored, setMirrored] = useState(false);
  const [cameraCount, setCameraCount] = useState(0);
  const [flash, setFlash] = useState(false);
  const [pressed, setPressed] = useState(false);

  const stop = useCallback(() => {
    requestRef.current += 1;
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  /** ขอสตรีม — ปิดตัวเดิมก่อนเสมอ; คืน true ถ้าสำเร็จ */
  const start = useCallback(
    async (wanted: Facing, strict: boolean): Promise<boolean> => {
      stop();
      const requestId = requestRef.current;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            // ค่าเริ่มต้นขอกล้องหลังแบบ ideal → ไม่มีกล้องหลังเบราว์เซอร์ให้กล้องหน้าแทนเอง
            facingMode: strict ? { exact: wanted } : { ideal: wanted },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (requestId !== requestRef.current) {
          stopStream(stream);
          return false;
        }
        streamRef.current = stream;

        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const count = devices.filter((d) => d.kind === "videoinput").length;
        setCameraCount(count);

        // กล้องโน้ตบุ๊ก/เว็บแคมมักไม่บอก facingMode → ถือเป็นกล้องหน้า (ภาพแบบส่องกระจก)
        const actual = stream.getVideoTracks()[0]?.getSettings().facingMode;
        const actualFacing: Facing =
          actual === "user" || actual === "environment" ? actual : count <= 1 ? "user" : wanted;
        setFacing(actualFacing);
        setMirrored(actualFacing === "user");

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setError(null);
        setStatus("live");
        return true;
      } catch (err) {
        if (requestId !== requestRef.current) return false;
        setError(toCameraError(err));
        setStatus("error");
        return false;
      }
    },
    [stop],
  );

  // เข้าโหมดกล้อง → ขอกล้องหลัง / กล่องปิด หรือออกจากโหมด → ปิดสตรีม
  useEffect(() => {
    if (!active) {
      stop();
      return;
    }
    const frame = requestAnimationFrame(() => void start("environment", false));
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [active, start, stop]);

  // สลับแท็บไปนาน → ปิดกล้อง (ไฟกล้องดับ) แล้วขอใหม่ตอนกลับมา
  const facingRef = useRef(facing);
  useEffect(() => {
    facingRef.current = facing;
  }, [facing]);
  useEffect(() => {
    if (!active) return;
    let timer: number | undefined;
    let stoppedWhileHidden = false;
    const handleVisibility = () => {
      if (document.hidden) {
        timer = window.setTimeout(() => {
          if (streamRef.current) {
            stop();
            stoppedWhileHidden = true;
          }
        }, HIDDEN_STOP_MS);
      } else {
        window.clearTimeout(timer);
        if (stoppedWhileHidden) {
          stoppedWhileHidden = false;
          setStatus("starting");
          void start(facingRef.current, false);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [active, start, stop]);

  const handleSwitch = async () => {
    const previous = facing;
    const next: Facing = previous === "environment" ? "user" : "environment";
    setNotice(null);
    setStatus("starting");
    // start() ปิดสตรีมเดิมก่อนขอใหม่เสมอ
    const ok = await start(next, true);
    if (!ok) {
      // ขอใหม่ไม่สำเร็จ → กลับไปใช้กล้องเดิม แล้วแจ้งผู้ใช้
      const restored = await start(previous, false);
      if (restored) setNotice("สลับกล้องไม่สำเร็จ กำลังใช้กล้องเดิม");
    }
  };

  const handleShutter = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return;

    // ย่อให้ด้านยาวไม่เกิน 2000px — บันทึกแบบไม่กลับด้านเสมอ (กลับด้านเฉพาะตอนแสดงผลด้วย CSS)
    const scale = Math.min(1, MAX_LONG_SIDE / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);

    video.pause();
    setStatus("frozen");
    setFlash(true);
    window.setTimeout(() => setFlash(false), 60);
  };

  const handleRetake = () => {
    setStatus("live");
    void videoRef.current?.play().catch(() => undefined);
  };

  const handleUse = () => {
    canvasRef.current?.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" }));
      },
      "image/jpeg",
      JPEG_QUALITY,
    );
  };

  const mirrorStyle = mirrored ? { transform: "scaleX(-1)" } : undefined;

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#241C16] text-center">
      {/* ภาพสด — เล่นอัตโนมัติ ไม่มีเสียง ครอบเต็มกรอบไม่บิดเบี้ยว */}
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={`absolute inset-0 h-full w-full object-cover ${status === "live" ? "" : "invisible"}`}
        style={mirrorStyle}
      />
      {/* ภาพนิ่งหลังกดชัตเตอร์ (ข้อมูลจริงไม่กลับด้าน) */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full object-cover ${status === "frozen" ? "" : "hidden"}`}
        style={mirrorStyle}
      />

      {/* แฟลชวาบตอนถ่าย */}
      <div
        className="pointer-events-none absolute inset-0 bg-white"
        style={{ opacity: flash ? 0.85 : 0, transition: flash ? "none" : "opacity 320ms ease-out" }}
      />

      {status === "starting" && (
        <p className="absolute inset-0 flex items-center justify-center text-[14.5px] text-white/70">
          กำลังเปิดกล้อง…
        </p>
      )}

      {status === "error" && error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-8">
          <p className="text-[15px] font-medium text-white">{ERROR_TEXT[error]}</p>
          {error === "denied" && (
            <p className="text-[13.5px] text-white/70">
              เปิดสิทธิ์ใช้กล้องได้จากไอคอนด้านซ้ายของแถบที่อยู่เว็บ แล้วลองอีกครั้ง
            </p>
          )}
          <p className="mt-2 text-[14.5px] text-white/80">
            <button
              type="button"
              onClick={onUploadInstead}
              className="text-[#F1C9B4] underline decoration-1 underline-offset-[3px]"
            >
              อัปโหลดรูปแทน
            </button>
            {error !== "notFound" && (
              <>
                {" "}หรือ{" "}
                <button
                  type="button"
                  onClick={() => {
                    setStatus("starting");
                    void start(facing, false);
                  }}
                  className="text-[#F1C9B4] underline decoration-1 underline-offset-[3px]"
                >
                  ลองอีกครั้ง
                </button>
              </>
            )}
          </p>
        </div>
      )}

      {notice && status === "live" && (
        <p className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-[#241C16]/70 px-3 py-1 text-[12.5px] text-white">
          {notice}
        </p>
      )}

      {/* แถบปุ่มล่าง */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-5 pb-5 pt-10 [background:linear-gradient(to_top,rgba(36,28,22,0.55),transparent)]">
        {status === "frozen" ? (
          <div className="flex w-full items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRetake}
              className="rounded-full border border-white/70 px-5 py-2 text-[14px] text-white transition hover:bg-white/10"
            >
              ถ่ายใหม่
            </button>
            <button
              type="button"
              onClick={handleUse}
              className="rounded-full bg-white px-5 py-2 text-[14px] font-medium text-[#3B2C25] transition hover:bg-[#F7F1E9]"
            >
              ใช้รูปนี้
            </button>
          </div>
        ) : (
          <>
            {/* ย้อนกลับ — ซ้ายล่าง */}
            <button
              type="button"
              aria-label="กลับไปอัปโหลดรูป"
              onClick={onBack}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
            >
              <svg viewBox="0 0 20 20" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12.5 4.5L7 10l5.5 5.5" />
              </svg>
            </button>

            {/* ชัตเตอร์ — กลางล่าง */}
            <button
              type="button"
              aria-label="ถ่ายรูป"
              disabled={status !== "live"}
              onClick={handleShutter}
              onPointerDown={() => setPressed(true)}
              onPointerUp={() => setPressed(false)}
              onPointerLeave={() => setPressed(false)}
              className={`h-16 w-16 rounded-full border-[5px] border-white/90 bg-white transition-transform duration-100 disabled:opacity-40 ${
                pressed ? "scale-90" : "scale-100"
              }`}
              style={{ boxShadow: "inset 0 0 0 3px #241C16" }}
            />

            {/* สลับกล้อง — ขวาล่าง (ซ่อนถ้ามีกล้องตัวเดียว) */}
            {cameraCount > 1 ? (
              <button
                type="button"
                aria-label="สลับกล้องหน้าหลัง"
                disabled={status !== "live"}
                onClick={handleSwitch}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 9a8 8 0 0 1 14.3-3.5L20 7" />
                  <path d="M20 3v4h-4" />
                  <path d="M20 15a8 8 0 0 1-14.3 3.5L4 17" />
                  <path d="M4 21v-4h4" />
                </svg>
              </button>
            ) : (
              <span className="h-10 w-10" aria-hidden />
            )}
          </>
        )}
      </div>
    </div>
  );
}
