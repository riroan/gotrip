import { TextInput, Text, View } from "react-native";
import type { TextInputProps } from "react-native";
import { useState, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { colors } from "@/lib/theme";

// 웹 components/ui/input.tsx 의 RN 포트.
// focus 시 cyan border + 18% glow ring (RN 은 boxShadow 미지원이라 elevation/색 ring 으로 대체).

type Props = Omit<TextInputProps, "style"> & {
  className?: string;
  // 검증 실패 시 빨간 보더. 외부에서 제어 (validation 메시지는 별도 노출).
  error?: boolean;
};

export const Input = forwardRef<TextInput, Props>(function Input(
  { className, onFocus, onBlur, error, ...props },
  ref,
) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      ref={ref}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      placeholderTextColor={colors.text3}
      selectionColor={error ? colors.danger : colors.cyan}
      className={cn(
        "h-12 rounded-md border bg-surface text-text px-3.5 text-body",
        error
          ? "border-danger"
          : focused
            ? "border-cyan"
            : "border-line",
        className as string,
      )}
      {...props}
    />
  );
});

export function Label({
  children,
  optional,
}: {
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <View className="flex-row items-baseline mb-1.5">
      <Text className="text-micro font-semibold text-text-3 uppercase tracking-wider">
        {children}
      </Text>
      {optional && (
        <Text className="text-micro text-text-4 ml-1 lowercase">(선택)</Text>
      )}
    </View>
  );
}

// 다행 텍스트 — 메모 입력용. min height 으로 시각 안정.
export const Textarea = forwardRef<TextInput, Props & { rows?: number }>(
  function Textarea(
    { className, rows = 3, onFocus, onBlur, error, ...props },
    ref,
  ) {
    const [focused, setFocused] = useState(false);
    return (
      <TextInput
        ref={ref}
        multiline
        numberOfLines={rows}
        textAlignVertical="top"
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        placeholderTextColor={colors.text3}
        selectionColor={error ? colors.danger : colors.cyan}
        className={cn(
          "rounded-md border bg-surface text-text px-3.5 py-2.5 text-body-s leading-relaxed",
          error
            ? "border-danger"
            : focused
              ? "border-cyan"
              : "border-line",
          className as string,
        )}
        style={{ minHeight: rows * 22 + 16 }}
        {...props}
      />
    );
  },
);
