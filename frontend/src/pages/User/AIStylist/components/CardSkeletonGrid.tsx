interface CardSkeletonGridProps {
  count: number;
  /** class ของกริด (จำนวนคอลัมน์/ระยะห่าง) */
  gridClassName: string;
  /** class ของการ์ด (เส้นขอบ/พื้น) */
  cardClassName: string;
  /** สีของแท่ง placeholder */
  barClassName: string;
}

/** การ์ดโครงระหว่างโหลด — ใช้ร่วมกันทั้งส่วน Mix & Match และ "เลือกทีละชิ้น" */
export default function CardSkeletonGrid({
  count,
  gridClassName,
  cardClassName,
  barClassName,
}: CardSkeletonGridProps) {
  return (
    <div className={gridClassName}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`animate-pulse p-2 ${cardClassName}`}>
          <div className={`aspect-[4/3] rounded-xl ${barClassName}`} />
          <div className="flex flex-col gap-2 px-1.5 pb-1.5 pt-3">
            <div className={`h-4 w-32 rounded ${barClassName}`} />
            <div className={`h-3 w-24 rounded ${barClassName}`} />
            <div className="mt-1 flex items-center justify-between">
              <div className={`h-4 w-16 rounded ${barClassName}`} />
              <div className={`h-7 w-16 rounded-full ${barClassName}`} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
