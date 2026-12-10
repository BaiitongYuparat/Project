import React from "react";

/**
 * ปุ่มสไตล์ลักชูรี่/โมเดิร์น
 *
 * เลือกสีตาม "หน้าที่" ของปุ่ม:
 *  - primary      ปุ่มหลักของหน้า (น้ำตาลเข้ม gradient)
 *  - cream        ปุ่มหลักฝั่ง Super Admin (ทอง gradient)
 *  - secondary    ปุ่มรอง พื้นครีม
 *  - outline / cream-outline  ปุ่มรองแบบเส้น / ทองอ่อน
 *  - ghost        ปุ่มข้อความ ไม่มีพื้น
 *  - success      อนุมัติ / ยืนยัน / เปิดใช้งาน
 *  - warning      ระงับ / พักการใช้งาน / ต้องระวัง
 *  - info         ดูรายละเอียด / ข้อมูลทั่วไป
 *  - danger / danger-outline  ลบ / ปฏิเสธ (แดงอ่อน)
 *  - delete       ลบถาวร (ทึบเข้ม)
 */
export type ButtonVariant =
    | 'primary' | 'secondary' | 'outline' | 'ghost'
    | 'cream' | 'cream-outline'
    | 'success' | 'warning' | 'info'
    | 'danger' | 'danger-outline' | 'delete'
    // ชื่อเดิม คงไว้เพื่อความเข้ากันได้
    | 'blue' | 'sage' | 'taupe';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: 'sm' | 'md' | 'lg';
    /** แสดงวงหมุนและปิดการกดระหว่างทำงาน */
    loading?: boolean;
    children: React.ReactNode;
}

const solid = 'shadow-[0_1px_2px_rgba(28,20,16,0.18),inset_0_1px_0_rgba(255,255,255,0.14)] hover:-translate-y-px';
const soft = 'ring-1 ring-inset';

const VARIANTS: Record<ButtonVariant, string> = {
    primary: `bg-gradient-to-b from-[#4F3D34] to-secondary text-[#F7F1E6] ${solid}
        hover:shadow-[0_8px_20px_-8px_rgba(59,44,37,0.55)] focus-visible:ring-secondary/30`,
    cream: `bg-gradient-to-b from-admin-500 to-admin-600 text-white ${solid}
        hover:shadow-[0_8px_20px_-8px_rgba(171,125,51,0.6)] focus-visible:ring-admin-300`,
    secondary: `bg-primary text-secondary ${soft} ring-secondary/10
        hover:bg-[#EAE1D2] hover:ring-secondary/20 focus-visible:ring-secondary/30`,
    outline: `bg-white/70 backdrop-blur text-secondary ${soft} ring-secondary/15 shadow-sm
        hover:bg-white hover:ring-secondary/35 focus-visible:ring-secondary/30`,
    'cream-outline': `bg-admin-50 text-admin-800 ${soft} ring-admin-200/70
        hover:bg-admin-100 hover:ring-admin-300 focus-visible:ring-admin-300`,
    ghost: `bg-transparent text-stone-600 hover:bg-stone-100 hover:text-stone-900 focus-visible:ring-stone-300`,
    success: `bg-emerald-50 text-emerald-800 ${soft} ring-emerald-600/15
        hover:bg-emerald-100 hover:ring-emerald-600/25 focus-visible:ring-emerald-300`,
    warning: `bg-amber-50 text-amber-800 ${soft} ring-amber-600/20
        hover:bg-amber-100 hover:ring-amber-600/30 focus-visible:ring-amber-300`,
    info: `bg-slate-50 text-slate-700 ${soft} ring-slate-500/15
        hover:bg-slate-100 hover:ring-slate-500/25 focus-visible:ring-slate-300`,
    danger: `bg-rose-50 text-rose-700 ${soft} ring-rose-600/15
        hover:bg-rose-100 hover:ring-rose-600/25 focus-visible:ring-rose-300`,
    'danger-outline': `bg-white text-rose-700 ${soft} ring-rose-200
        hover:bg-rose-50 hover:ring-rose-300 focus-visible:ring-rose-300`,
    delete: `bg-gradient-to-b from-stone-700 to-stone-900 text-white ${solid}
        hover:shadow-[0_8px_20px_-8px_rgba(28,25,23,0.6)] focus-visible:ring-stone-400`,
    blue: '',
    sage: '',
    taupe: '',
};
VARIANTS.blue = VARIANTS.primary;
VARIANTS.sage = VARIANTS.success;
VARIANTS.taupe = VARIANTS.secondary;

const SIZES = {
    sm: 'h-8 px-4 text-[13px] gap-1.5',
    md: 'h-10 px-5 text-sm gap-2',
    lg: 'h-12 px-7 text-base gap-2',
};

const Spinner = () => (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
);

const Button: React.FC<ButtonProps> = ({
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    className,
    disabled,
    ...props
}) => {
    const base = `
    inline-flex items-center justify-center whitespace-nowrap
    rounded-full font-medium select-none
    transition-all duration-200 ease-out active:translate-y-0 active:scale-[0.98]
    focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2
    disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none
    disabled:hover:translate-y-0 disabled:active:scale-100
    `;

    const combinedClassName = `${base} ${VARIANTS[variant] ?? VARIANTS.primary} ${SIZES[size] ?? SIZES.md} ${className ?? ''}`
        .replace(/\s+/g, ' ')
        .trim();

    return (
        <button
            type="button"
            className={combinedClassName}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            {...props}
        >
            {loading && <Spinner />}
            {children}
        </button>
    );
};

export default Button;
