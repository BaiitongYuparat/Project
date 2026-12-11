// หน้า System — ยังไม่มีฟีเจอร์ แสดง empty state ให้ดูเรียบร้อยไปก่อน
export default function System() {
    return (
        <div className="text-left">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-admin-600">
                Settings
            </p>
            <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-[#3B2C25]">
                System
            </h1>
            <p className="mt-1 text-sm text-[#928474]">ตั้งค่าระบบและการทำงานของแพลตฟอร์ม</p>

            <div className="mt-6 flex flex-col items-center justify-center rounded-2xl bg-white px-6 py-16 text-center border border-line shadow-card">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-admin-100 text-admin-700">
                    <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-7 w-7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                    </svg>
                </span>
                <h2 className="mt-4 text-base font-semibold text-[#3B2C25]">กำลังพัฒนา</h2>
                <p className="mt-1 max-w-sm text-sm text-[#928474]">
                    ส่วนตั้งค่าระบบจะเปิดให้ใช้งานเร็ว ๆ นี้
                </p>
            </div>
        </div>
    );
}
