import * as React from "react";
import { cn } from "@/lib/utils";

type InputProps = React.ComponentPropsWithoutRef<"input">;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "w-full h-10 rounded-[var(--radius-md)]",
          "bg-[var(--color-surface)] border border-[var(--color-line)]",
          "px-3 text-[var(--text-body)] text-[var(--color-text)]",
          "placeholder:text-[var(--color-text-4)]",
          "transition-[border-color,box-shadow]",
          "focus:outline-none focus:border-[var(--color-cyan)] focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-cyan)_18%,transparent)]",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          className,
        )}
        {...props}
      />
    );
  },
);

type TextareaProps = React.ComponentPropsWithoutRef<"textarea">;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ className, rows = 3, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(
          "w-full rounded-[var(--radius-md)]",
          "bg-[var(--color-surface)] border border-[var(--color-line)]",
          "px-3 py-2.5 text-[var(--text-body-s)] text-[var(--color-text)] leading-relaxed",
          "placeholder:text-[var(--color-text-4)]",
          "transition-[border-color,box-shadow] resize-none",
          "focus:outline-none focus:border-[var(--color-cyan)] focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-cyan)_18%,transparent)]",
          className,
        )}
        {...props}
      />
    );
  },
);

export function Label({
  htmlFor,
  children,
  optional,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-[var(--text-micro)] tracking-wider uppercase text-[var(--color-text-3)] font-semibold mb-1.5"
    >
      {children}
      {optional && (
        <span className="ml-1 text-[var(--color-text-4)] normal-case tracking-normal">
          (선택)
        </span>
      )}
    </label>
  );
}
