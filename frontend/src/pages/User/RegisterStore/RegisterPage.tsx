import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { registerBrand } from "../../../services/ShopAdmin/brandService";
import Input from "../../../components/Input";
import Button from "../../../components/Button";

const MAX_FILE_SIZE = 5 * 1024 * 1024; //กำหนดขนาดไฟล์สูงสุด 5MB
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];

const BENEFITS = [
    { title: "ลองชุดเสมือนจริงด้วย AI", desc: "ลูกค้าลองได้หลายชิ้นพร้อมกันในขั้นตอนเดียว" },
    { title: "วิเคราะห์รูปร่างอัตโนมัติ", desc: "แนะนำไซซ์และสินค้าที่เหมาะกับลูกค้าแต่ละคน" },
    { title: "จัดการร้านได้เอง", desc: "เพิ่มสินค้า ตารางไซซ์ และทีมแอดมินได้ในที่เดียว" },
];

const STEPS = ["กรอกข้อมูลและแนบเอกสาร", "ทีมงานตรวจสอบ", "รับผลทางอีเมลและเริ่มขาย"];

const formatSize = (bytes: number) =>
    bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function Section({ index, title, children }: { index: string; title: string; children: ReactNode }) {
    return (
        <fieldset className="grid gap-4">
            <legend className="mb-4 flex w-full items-center gap-3 text-left">
                <span className="font-serif text-sm italic text-[#A8854A]">{index}</span>
                <span className="text-sm font-semibold uppercase tracking-[0.12em] text-secondary">{title}</span>
                <span className="h-px flex-1 bg-secondary/10" />
            </legend>
            {children}
        </fieldset>
    );
}

export default function RegisterPage() {
    const navigate = useNavigate();
    const [form, setForm] = useState({
        brand_name: "",
        owner_name: "",
        email: "",
        phone_number: "",
        store_url: "",
        ebiz_reg_no: "",
    });
    const [file, setFile] = useState<File | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const [showSuccess, setShowSuccess] = useState(false);
    const [submittedEmail, setSubmittedEmail] = useState("");

    const [duplicateMsg, setDuplicateMsg] = useState("");

    const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    };

    const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0] ?? null;
        setFieldErrors((prev) => ({ ...prev, ebiz_registration: "" }));

        if (f && !ALLOWED_TYPES.includes(f.type)) {
            setFile(null);
            setFieldErrors((prev) => ({ ...prev, ebiz_registration: "รองรับเฉพาะ PDF, JPG, PNG" }));
            return;
        }
        if (f && f.size > MAX_FILE_SIZE) {
            setFile(null);
            setFieldErrors((prev) => ({ ...prev, ebiz_registration: "ไฟล์ต้องไม่เกิน 5MB" }));
            return;
        }
        setFile(f);
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setFieldErrors({});

        if (!file) {
            setFieldErrors({ ebiz_registration: "กรุณาแนบไฟล์ทะเบียนพาณิชย์อิเล็กทรอนิกส์" });
            return;
        }

        setLoading(true);
        try {
            const fd = new FormData();
            Object.entries(form).forEach(([k, v]) => fd.append(k, v));
            fd.append("ebiz_registration", file);
            await registerBrand(fd);
            setSubmittedEmail(form.email);
            setShowSuccess(true);
        } catch (err: any) {
            // axios เก็บคำตอบของ backend ไว้ที่ err.response
            const data = err.response?.data;
            if (err.response?.status === 409) {
                const fields: string[] = data?.fields ?? [];
                const errs: Record<string, string> = {};
                fields.forEach((f) => {
                    errs[f] = "ข้อมูลนี้ถูกใช้สมัครแล้ว";
                });
                setFieldErrors(errs);

                if (fields.includes("email")) {
                    setDuplicateMsg("อีเมลนี้ถูกใช้สมัครไปแล้ว กรุณาใช้อีเมลอื่น");
                } else {
                    setDuplicateMsg(data?.error ?? "ข้อมูลนี้ถูกใช้สมัครไปแล้ว กรุณาตรวจสอบและลองใหม่");
                }
            } else {
                setError(data?.error ?? "สมัครไม่สำเร็จ ลองใหม่อีกครั้ง");
            }
        } finally {
            setLoading(false);
        }
    };

    const fileError = fieldErrors.ebiz_registration;

    return (
        <div className="relative min-h-screen overflow-hidden bg-[#FAF7F4] text-left">
            {/* แสงพื้นหลังนุ่ม ๆ */}
            <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#E9DCC4]/60 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-[#F0E2CC]/70 blur-3xl" />

            <div className="relative mx-auto grid min-h-screen w-full max-w-6xl gap-8 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:py-14">
                {/* ฝั่งแนะนำแบรนด์ */}
                <aside className="relative flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-[#4F3D34] via-secondary to-[#2A1F1A] p-7 text-[#F7F1E6] shadow-[0_30px_60px_-30px_rgba(59,44,37,0.6)] sm:p-10 lg:sticky lg:top-10 lg:h-[calc(100vh-5rem)]">
                    <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border border-[#C9A66B]/20" />
                    <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full border border-[#C9A66B]/15" />

                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="mb-8 inline-flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-sm text-[#F7F1E6]/70 ring-1 ring-inset ring-[#F7F1E6]/15 transition hover:bg-white/5 hover:text-[#F7F1E6] focus:outline-none focus-visible:ring-[#C9A66B]"
                    >
                        <span aria-hidden="true">←</span>
                        ย้อนกลับ
                    </button>

                    <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#C9A66B]">For Brands</p>
                    <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
                        ร่วมเป็นส่วนหนึ่งของ
                        <span className="mt-1 block font-serif italic font-normal text-[#E3C891]">LongDress</span>
                    </h1>
                    <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#F7F1E6]/70">
                        เปิดร้านบนแพลตฟอร์มลองชุดเสมือนจริง ให้ลูกค้าเห็นตัวเองในชุดของคุณก่อนตัดสินใจซื้อ
                    </p>

                    <ul className="mt-8 hidden gap-5 sm:grid">
                        {BENEFITS.map((b) => (
                            <li key={b.title} className="flex gap-3">
                                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C9A66B]/15 text-xs text-[#E3C891] ring-1 ring-inset ring-[#C9A66B]/30">
                                    ✦
                                </span>
                                <div>
                                    <p className="text-sm font-medium">{b.title}</p>
                                    <p className="text-sm text-[#F7F1E6]/60">{b.desc}</p>
                                </div>
                            </li>
                        ))}
                    </ul>

                    <div className="mt-8 hidden border-t border-[#F7F1E6]/10 pt-6 lg:mt-auto lg:block">
                        <p className="mb-4 text-xs uppercase tracking-[0.2em] text-[#F7F1E6]/50">ขั้นตอนการสมัคร</p>
                        <ol className="grid gap-3">
                            {STEPS.map((s, i) => (
                                <li key={s} className="flex items-center gap-3 text-sm text-[#F7F1E6]/80">
                                    <span className="font-serif text-base italic text-[#C9A66B]">0{i + 1}</span>
                                    {s}
                                </li>
                            ))}
                        </ol>
                    </div>
                </aside>

                {/* ฟอร์มสมัคร */}
                <main className="rounded-3xl bg-white/80 p-6 shadow-[0_20px_50px_-30px_rgba(59,44,37,0.35)] ring-1 ring-secondary/5 backdrop-blur sm:p-10">
                    <div className="mb-8">
                        <h2 className="text-2xl font-semibold text-secondary">สมัครเปิดร้านค้า</h2>
                        <p className="mt-1 text-sm text-stone-500">
                            ช่องที่มีเครื่องหมาย <span className="text-[#A8854A]">*</span> จำเป็นต้องกรอก
                        </p>
                    </div>

                    <form onSubmit={onSubmit} className="grid gap-10">
                        <Section index="01" title="ข้อมูลแบรนด์">
                            <Input
                                label="ชื่อแบรนด์ / ร้านค้า *"
                                name="brand_name"
                                value={form.brand_name}
                                onChange={onChange}
                                error={fieldErrors.brand_name}
                                required
                            />
                            <Input
                                label="ลิงก์หน้าร้านออนไลน์ *"
                                name="store_url"
                                type="url"
                                placeholder="https://..."
                                value={form.store_url}
                                onChange={onChange}
                                error={fieldErrors.store_url}
                                required
                            />
                        </Section>

                        <Section index="02" title="ข้อมูลผู้ติดต่อ">
                            <Input
                                label="ชื่อ-นามสกุลเจ้าของ *"
                                name="owner_name"
                                value={form.owner_name}
                                onChange={onChange}
                                error={fieldErrors.owner_name}
                                required
                            />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Input
                                    label="อีเมล *"
                                    name="email"
                                    type="email"
                                    value={form.email}
                                    onChange={onChange}
                                    error={fieldErrors.email}
                                    hint="ใช้สำหรับรับผลการสมัครและเข้าสู่ระบบ"
                                    required
                                />
                                <Input
                                    label="เบอร์โทรศัพท์"
                                    name="phone_number"
                                    type="tel"
                                    value={form.phone_number}
                                    onChange={onChange}
                                    error={fieldErrors.phone_number}
                                />
                            </div>
                        </Section>

                        <Section index="03" title="เอกสารยืนยันกิจการ">
                            <Input
                                label="เลขทะเบียนพาณิชย์อิเล็กทรอนิกส์"
                                name="ebiz_reg_no"
                                value={form.ebiz_reg_no}
                                onChange={onChange}
                                error={fieldErrors.ebiz_reg_no}
                            />

                            <div>
                                <span className="mb-1 block text-md font-medium text-gray-700">
                                    ไฟล์ทะเบียนพาณิชย์อิเล็กทรอนิกส์ *
                                </span>
                                <label
                                    htmlFor="ebiz_registration"
                                    className={`group flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 transition focus-within:ring-2
                                        ${
                                            fileError
                                                ? "border-red-300 bg-red-50/50 focus-within:ring-red-100"
                                                : file
                                                  ? "border-[#C9A66B]/60 bg-[#FBF7EF] focus-within:ring-[#C9A66B]/40"
                                                  : "border-secondary/15 bg-[#FAF7F4] hover:border-[#C9A66B]/60 hover:bg-[#FBF7EF] focus-within:ring-primary"
                                        }`}
                                >
                                    <span
                                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg transition
                                            ${file ? "bg-[#C9A66B] text-white" : "bg-white text-secondary/60 ring-1 ring-secondary/10 group-hover:text-[#A8854A]"}`}
                                        aria-hidden="true"
                                    >
                                        {file ? "✓" : "↑"}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        {file ? (
                                            <>
                                                <span className="block truncate text-sm font-medium text-secondary">{file.name}</span>
                                                <span className="block text-xs text-stone-500">
                                                    {formatSize(file.size)} · คลิกเพื่อเปลี่ยนไฟล์
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <span className="block text-sm font-medium text-secondary">คลิกเพื่อเลือกไฟล์</span>
                                                <span className="block text-xs text-stone-500">PDF, JPG, PNG ไม่เกิน 5MB</span>
                                            </>
                                        )}
                                    </span>
                                    <input
                                        id="ebiz_registration"
                                        name="ebiz_registration"
                                        type="file"
                                        accept="application/pdf,image/jpeg,image/png"
                                        onChange={onFileChange}
                                        aria-invalid={!!fileError}
                                        aria-describedby={fileError ? "ebiz_registration-msg" : undefined}
                                        className="sr-only"
                                    />
                                </label>
                                {fileError && (
                                    <p id="ebiz_registration-msg" className="mt-1 text-sm text-red-600">
                                        {fileError}
                                    </p>
                                )}
                            </div>
                        </Section>

                        <div className="grid gap-4">
                            {error && (
                                <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-inset ring-rose-600/15">
                                    {error}
                                </p>
                            )}

                            <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
                                {loading ? "กำลังส่ง..." : "ส่งใบสมัคร"}
                            </Button>

                            <p className="text-center text-xs text-stone-500">
                                ทีมงานจะตรวจสอบข้อมูลและแจ้งผลกลับทางอีเมลที่ลงทะเบียนไว้
                            </p>
                        </div>
                    </form>
                </main>
            </div>

            {showSuccess && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-secondary/40 p-4 backdrop-blur-sm">
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl"
                    >
                        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-b from-[#C9A66B] to-[#A8854A] text-3xl text-white shadow-[0_10px_25px_-10px_rgba(168,133,74,0.7)]">
                            ✓
                        </div>

                        <h2 className="mb-2 text-2xl font-semibold text-secondary">ส่งใบสมัครเรียบร้อยแล้ว</h2>

                        <p className="text-sm leading-relaxed text-stone-600">
                            ขอบคุณที่สนใจร่วมเป็นส่วนหนึ่งของ LongDress
                            <br />
                            กรุณารอแอดมินตรวจสอบข้อมูล และจะแจ้งผลกลับไปทางอีเมล
                        </p>

                        <p className="mt-4 break-all rounded-xl bg-[#FBF7EF] px-3 py-2.5 text-sm font-semibold text-[#7A5C2E] ring-1 ring-inset ring-[#C9A66B]/30">
                            {submittedEmail}
                        </p>

                        <Button
                            type="button"
                            variant="primary"
                            size="lg"
                            className="mt-6 w-full"
                            onClick={() => navigate("/")}
                        >
                            กลับสู่หน้าหลัก
                        </Button>
                    </div>
                </div>
            )}
            {duplicateMsg && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-secondary/40 p-4 backdrop-blur-sm">
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl"
                    >
                        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 text-3xl text-rose-600 ring-1 ring-inset ring-rose-600/15">
                            !
                        </div>

                        <h2 className="mb-2 text-2xl font-semibold text-secondary">ไม่สามารถสมัครได้</h2>

                        <p className="text-sm text-stone-600">{duplicateMsg}</p>

                        <Button
                            type="button"
                            variant="primary"
                            size="lg"
                            className="mt-6 w-full"
                            onClick={() => setDuplicateMsg("")}
                        >
                            ตกลง
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
