import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

import type { RootState } from "../../store/store";
import { useRequireAuth } from "../../hooks/useRequireAuth";
import { listTryOns, type TryOnJob } from "../../services/tryonService";
import { ANGLES } from "../tryon/types";
import ResultActions from "../tryon/ResultActions";

import Button from "../Button";
import EmptyState from "./EmptyState";
import { IonIcon } from "@ionic/react";
import { expandOutline, timeOutline } from "ionicons/icons";

const angleLabel = (view: TryOnJob["view"]) => ANGLES.find((a) => a.key === view)?.label ?? "-";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });

export default function TryOnHistory() {
  const user = useSelector((state: RootState) => state.user.user);
  const requireAuth = useRequireAuth();

  const [jobs, setJobs] = useState<TryOnJob[] | null>(null);
  const [error, setError] = useState(false);
  const [active, setActive] = useState<TryOnJob | null>(null);

  useEffect(() => {
    if (user === null) return;
    let cancelled = false;
    listTryOns()
      .then((data) => !cancelled && setJobs(data.filter((j) => j.image_url)))
      .catch((err) => {
        console.error("Load try-on history failed:", err);
        if (!cancelled) {
          setError(true);
          setJobs([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // ปิด lightbox ด้วย Esc
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setActive(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  if (user === null) {
    return (
      <EmptyState
        icon={timeOutline}
        title="เข้าสู่ระบบเพื่อดูประวัติการลอง"
        action={
          <Button variant="primary" size="md" onClick={() => requireAuth()}>
            เข้าสู่ระบบ
          </Button>
        }
      />
    );
  }

  if (jobs === null) {
    return (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-[22px] bg-[#EFE3D8]" />
        ))}
      </div>
    );
  }

  if (jobs.length === 0) {
    return (
      <EmptyState
        icon={timeOutline}
        title={error ? "โหลดประวัติไม่สำเร็จ" : "ยังไม่มีประวัติการลอง"}
        desc={error ? "กรุณาลองใหม่อีกครั้ง" : "ภาพที่คุณเคยลองจะเก็บไว้ที่นี่"}
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {jobs.map((job) => (
          <button
            key={job.id}
            type="button"
            onClick={() => setActive(job)}
            className="group rounded-[22px] bg-white p-1.5 text-left shadow-[0_1px_2px_rgba(59,44,37,0.05),0_10px_28px_-18px_rgba(59,44,37,0.3)] ring-1 ring-secondary/[0.07] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_44px_-22px_rgba(168,133,74,0.5)] hover:ring-[#C9A66B]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A66B]"
          >
            <div className="relative aspect-[3/4] overflow-hidden rounded-[18px] bg-[#EFE3D8]">
              <img
                src={job.image_url!}
                alt={`ภาพลอง ${formatDate(job.created_at)}`}
                loading="lazy"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#2A1F1A]/40 to-transparent opacity-0 transition duration-300 group-hover:opacity-100" />
              <span className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-secondary opacity-0 shadow-sm backdrop-blur-sm transition group-hover:opacity-100">
                <IonIcon icon={expandOutline} />
              </span>
            </div>
            <div className="px-1.5 pb-1 pt-2.5">
              <p className="text-sm font-medium text-secondary">มุม{angleLabel(job.view)}</p>
              <p className="text-xs text-secondary/60">{formatDate(job.created_at)}</p>
            </div>
          </button>
        ))}
      </div>

      {active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ภาพที่เคยลอง"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14100D]/70 p-4 backdrop-blur-[3px]"
          onClick={() => setActive(null)}
        >
          <div
            className="max-h-full w-full max-w-md animate-login-pop overflow-y-auto rounded-[28px] bg-[#FBF8F3] p-5 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={active.image_url!}
              alt="ภาพที่เคยลอง"
              className="max-h-[65vh] w-full rounded-[20px] object-contain"
            />
            <p className="mt-3 text-center text-sm text-secondary/70">
              มุม{angleLabel(active.view)} · {formatDate(active.created_at)}
            </p>
            <ResultActions jobId={active.id} url={active.image_url!} reported={active.reported} reportable={active.reportable} label={`history-${angleLabel(active.view)}`} />
            <Button
              variant="ghost"
              size="md"
              className="mt-3 w-full"
              onClick={() => setActive(null)}
            >
              ปิด
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
