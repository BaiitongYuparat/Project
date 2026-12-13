import { useState } from "react";
import { isAxiosError } from "axios";
import Button from "../../../components/Button";
import Switch from "../../../components/Switch";
import { DAILY_LIMIT_MAX } from "../../../services/SuperAdmin/tryonConfigService";
import { updateUserTryOnQuota } from "../../../services/userService";
import type { User } from "../../../types/user";

type Props = {
    user: User;
    defaultLimit: number | null; // ค่ากลางจากหน้า System (null = ยังโหลดไม่ได้)
    onClose: () => void;
    onSaved: (user: User) => void;
};

export default function TryOnQuotaModal({ user, defaultLimit, onClose, onSaved }: Props) {
    const [unlimited, setUnlimited] = useState(!!user.tryon_unlimited);
    const [useDefault, setUseDefault] = useState(user.daily_limit_override == null);
    const [limit, setLimit] = useState(String(user.daily_limit_override ?? defaultLimit ?? 3));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const n = Number(limit);
    const limitOk = limit.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= DAILY_LIMIT_MAX;
    const canSave = unlimited || useDefault || limitOk;

    const handleSave = async () => {
        if (!canSave) return;
        try {
            setSaving(true);
            setError(null);
            const updated = await updateUserTryOnQuota(user.id, {
                unlimited,
                daily_limit_override: useDefault ? null : n,
            });
            onSaved({ ...user, ...updated });
        } catch (err) {
            const msg = isAxiosError(err) ? err.response?.data?.error : undefined;
            setError(typeof msg === "string" ? msg : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="ตั้งโควตา gen รูป"
            onClick={onClose}
        >
            <div
                className="w-full max-w-md space-y-5 rounded-2xl bg-white p-6 text-left shadow-xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div>
                    <h3 className="text-base font-bold text-stone-900">โควตา gen รูป</h3>
                    <p className="mt-1 break-all text-sm text-stone-500">{user.name ?? user.email}</p>
                </div>

                <Switch
                    checked={unlimited}
                    onChange={setUnlimited}
                    label="Unlimited (สำหรับบัญชีทดลอง)"
                />

                <div className={`space-y-3 ${unlimited ? "opacity-50" : ""}`}>
                    <Switch
                        checked={useDefault}
                        onChange={setUseDefault}
                        disabled={unlimited}
                        label={`ใช้ค่ากลาง${defaultLimit !== null ? ` (${defaultLimit} รูป/วัน)` : ""}`}
                    />
                    <label className="flex flex-col gap-1 text-sm text-stone-700">
                        กำหนดเอง (รูปต่อวัน)
                        <input
                            type="number"
                            min={0}
                            max={DAILY_LIMIT_MAX}
                            step={1}
                            value={limit}
                            disabled={unlimited || useDefault}
                            onChange={(e) => setLimit(e.target.value)}
                            aria-invalid={!unlimited && !useDefault && !limitOk}
                            className="w-28 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-300 disabled:bg-stone-100 disabled:text-stone-400"
                        />
                        {!unlimited && !useDefault && !limitOk && (
                            <span className="text-xs text-red-600">กรอกจำนวนเต็ม 0–{DAILY_LIMIT_MAX}</span>
                        )}
                    </label>
                </div>

                <p className="text-xs text-stone-500">
                    Unlimited ข้ามเฉพาะโควตารายวัน ส่วนจำนวนงานที่ประมวลผลพร้อมกันยังถูกจำกัดตามค่าในหน้า System
                </p>

                {error && <p className="text-sm text-red-600">{error}</p>}

                <div className="flex justify-end gap-2">
                    <Button variant="outline" disabled={saving} onClick={onClose}>
                        ยกเลิก
                    </Button>
                    <Button variant="cream" loading={saving} disabled={!canSave} onClick={handleSave}>
                        บันทึก
                    </Button>
                </div>
            </div>
        </div>
    );
}
