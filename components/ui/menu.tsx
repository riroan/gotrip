"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({
  children,
  align = "end",
  sideOffset = 6,
  className,
}: {
  children: React.ReactNode;
  align?: "start" | "center" | "end";
  sideOffset?: number;
  className?: string;
}) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align={align}
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(
          "z-50 min-w-[180px] rounded-[var(--radius-md)] p-1",
          "bg-[var(--color-overlay)] border border-[var(--color-line-2)]",
          "shadow-[var(--shadow-float)]",
          "origin-[var(--radix-dropdown-menu-content-transform-origin)]",
          "data-[state=open]:opacity-100 data-[state=closed]:opacity-0",
          "data-[state=open]:scale-100 data-[state=closed]:scale-95",
          "transition-[opacity,transform] duration-[var(--duration-micro)] ease-[var(--ease-out)]",
          className,
        )}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

type MenuItemProps = {
  children: React.ReactNode;
  onSelect?: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
};

export function MenuItem({
  children,
  onSelect,
  tone = "default",
  disabled,
}: MenuItemProps) {
  return (
    <DropdownMenu.Item
      disabled={disabled}
      onSelect={(e) => {
        e.preventDefault();
        onSelect?.();
      }}
      className={cn(
        // 모바일에서는 시각 40px → hit area 44px 로 확장(tap-target). 데스크탑은 컴팩트 유지.
        "pressable tap-target flex items-center gap-2.5 px-3 h-10 rounded-[var(--radius-sm)]",
        "text-[var(--text-body-s)] outline-none select-none cursor-pointer",
        "data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed",
        tone === "danger"
          ? "text-[var(--color-danger)] data-[highlighted]:bg-[color-mix(in_oklab,var(--color-danger)_14%,transparent)]"
          : "text-[var(--color-text-2)] data-[highlighted]:bg-[var(--color-elevated)] data-[highlighted]:text-[var(--color-text)]",
      )}
    >
      {children}
    </DropdownMenu.Item>
  );
}

export function MenuSeparator() {
  return (
    <DropdownMenu.Separator className="h-px my-1 bg-[var(--color-line)]" />
  );
}
