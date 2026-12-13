import { useEffect, type ReactNode } from "react";
import { useForm } from "react-hook-form";

import Input from "./Input";
import type { BodyData } from "../services/bodyService";
import Button from "./Button";
import FormCard from "./FormCard";
import { bodyOutline, resizeOutline } from "ionicons/icons";

export type BodyFormValues = {
  height: number;
  weight: number;
  chest: number | null;
  waist: number | null;
  hips: number | null;
};

type BodyFormProps = {
  initialData?: BodyData | null;
  onSubmit: (data: BodyFormValues) => void | Promise<void>;
  isLoading?: boolean;
  /** เนื้อหาเพิ่มเติมก่อนปุ่มบันทึก */
  children?: ReactNode;
};

export default function BodyForm({
  initialData,
  onSubmit,
  isLoading = false,
  children,
}: BodyFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<BodyFormValues>({
    defaultValues: {
      height: initialData?.height ?? undefined,
      weight: initialData?.weight ?? undefined,
      chest: initialData?.chest ?? undefined,
      waist: initialData?.waist ?? undefined,
      hips: initialData?.hips ?? undefined,
    },
  });

  // body ใน store ถูกโหลดซ้ำได้ (AppContent / BodyPage) และได้ object ใหม่ทุกครั้ง
  // → reset เฉพาะเมื่อค่าเปลี่ยนจริง และไม่ทับสิ่งที่ผู้ใช้กำลังพิมพ์
  const { height, weight, chest, waist, hips } = initialData ?? {};

  useEffect(() => {
    if (isDirty) return;
    reset({
      height: height ?? undefined,
      weight: weight ?? undefined,
      chest: chest ?? undefined,
      waist: waist ?? undefined,
      hips: hips ?? undefined,
    });
  }, [height, weight, chest, waist, hips, isDirty, reset]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormCard icon={bodyOutline} title="ส่วนสูงและน้ำหนัก">
      <div className="grid grid-cols-2 gap-3">
        <Input
        label="ส่วนสูง"
        variant="soft"
        type="number"
        placeholder="เช่น 165"
        suffix="ซม."
        disabled={isLoading}
        {...register("height", {
          valueAsNumber: true,
          required: "กรุณากรอกส่วนสูง",
          min: { value: 1, message: "ส่วนสูงต้องมากกว่า 0" },
          max: { value: 300, message: "ส่วนสูงไม่ถูกต้อง" },
          validate: (value) =>
            Number.isFinite(value) || "กรุณากรอกส่วนสูงให้ถูกต้อง",
        })}
        error={errors.height?.message}
      />

      <Input
        label="น้ำหนัก"
        variant="soft"
        type="number"
        step="0.1"
        placeholder="เช่น 55"
        suffix="กก."
        disabled={isLoading}
        {...register("weight", {
          valueAsNumber: true,
          required: "กรุณากรอกน้ำหนัก",
          min: { value: 1, message: "น้ำหนักต้องมากกว่า 0" },
          max: { value: 150, message: "น้ำหนักไม่ถูกต้อง" },
          validate: {
            isNumber: (value) =>
              Number.isFinite(value) || "กรุณากรอกน้ำหนักให้ถูกต้อง",
            oneDecimal: (value) =>
              (Number.isFinite(value) &&
                Math.abs(value * 10 - Math.round(value * 10)) < 1e-9) ||
              "กรุณากรอกทศนิยมไม่เกิน 1 ตำแหน่ง",
          },
        })}
        error={errors.weight?.message}
      />
      </div>
      </FormCard>

      <FormCard icon={resizeOutline} title="สัดส่วนรอบตัว" desc="ใช้สายวัดแนบตัวพอดี ไม่รัดแน่น">
      <div className="flex flex-col gap-4">
        <Input
        label="รอบอก"
        variant="soft"
        inline
        hint="ผ่านส่วนที่กว้างที่สุด"
        type="number"
        placeholder="เช่น 32"
        suffix="นิ้ว"
        disabled={isLoading}
        {...register("chest", {
          setValueAs: (value) => (value === "" ? null : Number(value)),
          validate: (value) =>
            value === null ||
            (Number.isFinite(value) && value >= 1 && value <= 300) ||
            "รอบอกต้องอยู่ระหว่าง 1–300 นิ้ว",
        })}
        error={errors.chest?.message}
      />

      <Input
        label="รอบเอว"
        variant="soft"
        inline
        hint="ผ่านส่วนที่เล็กที่สุด"
        type="number"
        placeholder="เช่น 24"
        suffix="นิ้ว"
        disabled={isLoading}
        {...register("waist", {
          setValueAs: (value) => (value === "" ? null : Number(value)),
          validate: (value) =>
            value === null ||
            (Number.isFinite(value) && value >= 1 && value <= 300) ||
            "รอบเอวต้องอยู่ระหว่าง 1–300 นิ้ว",
        })}
        error={errors.waist?.message}
      />

      <Input
        label="รอบสะโพก"
        variant="soft"
        inline
        hint="ผ่านส่วนที่กว้างที่สุด"
        type="number"
        placeholder="เช่น 34"
        suffix="นิ้ว"
        disabled={isLoading}
        {...register("hips", {
          setValueAs: (value) => (value === "" ? null : Number(value)),
          validate: (value) =>
            value === null ||
            (Number.isFinite(value) && value >= 1 && value <= 300) ||
            "รอบสะโพกต้องอยู่ระหว่าง 1–300 นิ้ว",
        })}
        error={errors.hips?.message}
      />
      </div>
      </FormCard>
      {children}
      <Button type="submit" disabled={isLoading} size="lg" className="w-full">
        {isLoading ? "กำลังบันทึก" : "บันทึกข้อมูล"}
      </Button>
    </form>
  );
}
