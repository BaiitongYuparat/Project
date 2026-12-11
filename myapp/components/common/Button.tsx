import { Text, TouchableOpacity } from "react-native";

type CustomButtonProp = {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
  disabled?: boolean;
};

export const CustomButton = ({
  title,
  onPress,
  variant = "primary",
  size = "md",
  className = "",
  disabled = false,
}: CustomButtonProp) => {
  const variantClasses = {
    // ปุ่มหลัก — น้ำตาลเข้มทึบ
    primary: "bg-[#3E322D] border border-[#3E322D] active:bg-[#2B221E]",
    // ปุ่มรอง — ขอบบางโปร่ง
    secondary: "bg-transparent border border-[#3E322D]/20 active:bg-[#F3EBE4]",
    danger: "bg-transparent border border-red-200 active:bg-red-50",
  };

  const textVariantClasses = {
    primary: "text-white",
    secondary: "text-[#3E322D]",
    danger: "text-red-700",
  };

  const sizeClasses = {
    sm: "px-3 py-2",
    md: "px-4 py-3",
    lg: "px-6 py-4",
  };

  const textSizeClasses = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-lg",
  };

  return (
    <TouchableOpacity
      className={[
        variantClasses[variant],
        sizeClasses[size],
        "rounded-full items-center justify-center",
        disabled ? "opacity-50" : "",
        className,
      ].join(" ")}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
    >
      <Text
        className={[
          "font-medium",
          textVariantClasses[variant],
          textSizeClasses[size],
        ].join(" ")}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
};