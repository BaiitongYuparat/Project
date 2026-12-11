import type { ReactNode } from "react";

interface SectionTitleProps {
  children: ReactNode;
  subtitle?: string;
}

// หัวข้อของแต่ละ section ในหน้า ProductDetail — แถบสีด้านซ้าย + คำอธิบายเสริมได้
export default function SectionTitle({ children, subtitle }: SectionTitleProps) {
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-3 text-left text-lg font-semibold tracking-tight text-[#3E2C25]">
        <span className="h-5 w-1 rounded-full bg-gradient-to-b from-[#C9A66B] to-[#A8854A]" aria-hidden="true" />
        {children}
        <span className="h-px flex-1 bg-secondary/10" aria-hidden="true" />
      </h2>
      {subtitle && (
        <p className="mt-1 pl-4 text-left text-xs text-[#947D6D]">{subtitle}</p>
      )}
    </div>
  );
}
