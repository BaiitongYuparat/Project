import React, { useState } from "react";
import { Text, TextInput, TextInputProps, View } from "react-native";

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  touched?: boolean;
  /** หน่วยท้ายช่อง เช่น ซม. */
  suffix?: string;
  /** คำอธิบายใต้ label */
  hint?: string;
  /** วาง label ซ้าย ช่องกรอกขวา */
  inline?: boolean;
}

export default function CustomInput({
  label,
  error,
  touched,
  suffix,
  hint,
  inline = false,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const hasError = touched && error;

  return (
    <View className="w-full">
      <View className={inline ? "flex-row items-center" : ""}>
        {label && (
          <View className={inline ? "mr-3 flex-1" : "mb-1.5 ml-1"}>
            <Text className="text-sm font-medium text-espresso">{label}</Text>
            {!!hint && <Text className="mt-0.5 text-xs text-[#8A7F72]">{hint}</Text>}
          </View>
        )}

        <View
          className={`flex-row items-center rounded-2xl border bg-ivory px-4 ${inline ? "w-36" : "w-full"} ${
            hasError ? "border-red-400" : isFocused ? "border-gold" : "border-gold/25"
          }`}
        >
          <TextInput
            accessibilityLabel={label}
            className="h-12 min-w-0 flex-1 text-base font-semibold text-espresso"
            placeholderTextColor="#B9AEA4"
            onFocus={(e) => {
              setIsFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setIsFocused(false);
              onBlur?.(e);
            }}
            {...props}
          />
          {!!suffix && <Text className="ml-2 text-xs text-[#8A7F72]">{suffix}</Text>}
        </View>
      </View>

      {hasError && (
        <Text className={`ml-1 mt-1 text-xs text-red-500 ${inline ? "text-right" : ""}`}>{error}</Text>
      )}
    </View>
  );
}
