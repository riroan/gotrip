import * as React from "react";
import { cn } from "@/lib/utils";

type CardProps = React.ComponentPropsWithoutRef<"div"> & {
  interactive?: boolean;
  pad?: "sm" | "md" | "lg";
};

const padding = {
  sm: "p-3",
  md: "p-4",
  lg: "p-5",
} as const;

export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, interactive, pad = "md", children, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        "rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-line)]",
        interactive && "liftable cursor-pointer hover:border-[var(--color-line-2)] hover:bg-[var(--color-elevated)]",
        padding[pad],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
});
