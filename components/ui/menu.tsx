"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useBackClose } from "@/lib/hooks/use-back-close";
import { cn } from "@/lib/utils";

const CloseMenu = createContext<() => void>(() => {});

export function Menu({ open, onOpenChange, ...props }: React.ComponentProps<typeof DropdownMenu.Root>) {
  const [own, setOwn] = useState(false);
  const change = (v: boolean) => {
    setOwn(v);
    onOpenChange?.(v);
  };
  const latest = useRef(change);
  useEffect(() => {
    latest.current = change;
  });
  const close = useMemo(() => () => latest.current(false), []);
  return (
    <CloseMenu.Provider value={close}>
      <DropdownMenu.Root {...props} open={open ?? own} onOpenChange={change} />
    </CloseMenu.Provider>
  );
}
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
          // 항목이 많으면(한 달 여행의 Day 30개 등) 화면을 넘지 않게 스크롤
          "z-50 min-w-[180px] max-h-[min(60dvh,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto rounded-[var(--radius-md)] p-1",
          "on-overlay bg-[var(--color-overlay)] border border-[var(--color-line-2)]",
          // 메뉴 자체가 포커스를 받아도 전역 포커스 링(두꺼운 청록 테두리) 대신 원래 그림자 — 항목은 강조색으로 표시
          "outline-none shadow-[var(--shadow-float)]!",
          "origin-[var(--radix-dropdown-menu-content-transform-origin)]",
          "data-[state=open]:opacity-100 data-[state=closed]:opacity-0",
          "data-[state=open]:scale-100 data-[state=closed]:scale-95",
          "transition-[opacity,transform] duration-[var(--duration-micro)] ease-[var(--ease-out)]",
          className,
        )}
      >
        <BackCloses />
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

/** 메뉴가 떠 있는 동안만 그려짐 — 뒤로 가기로 메뉴만 닫고, 바깥 터치를 막음 */
function BackCloses() {
  const ref = useRef<HTMLSpanElement>(null);
  // 바깥을 누르면 메뉴만 닫히고 밑의 버튼은 안 눌리게 덮는 투명 막 (globals.css 의 pointer-events).
  // React 로 그리면 누름이 메뉴를 연 카드까지 올라가 카드가 열리므로 직접 붙임.
  useEffect(() => {
    const menu = ref.current?.closest("[data-radix-popper-content-wrapper]");
    const cover = document.createElement("div");
    cover.setAttribute("aria-hidden", "true");
    cover.style.cssText = "position:fixed;inset:0;z-index:50;cursor:pointer"; // cursor — iOS 가 누름으로 쳐 주게
    menu?.before(cover);
    return () => cover.remove();
  }, []);
  useBackClose(true, useContext(CloseMenu), false);
  return <span ref={ref} hidden />;
}

type MenuItemProps = {
  children: React.ReactNode;
  onSelect?: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
  // 외부 링크 항목. 실제 <a> 로 렌더 — iOS 는 사용자가 탭한 링크여야 universal link
  // (Google 지도 앱, Apple 지도 앱 등) 로 넘겨줌. window.open 은 앱 전환이 불안정.
  href?: string;
  // true 면 고른 뒤에도 메뉴를 열어 둠 (기본은 닫힘)
  keepOpen?: boolean;
};

export function MenuItem({
  children,
  onSelect,
  tone = "default",
  disabled,
  href,
  keepOpen,
}: MenuItemProps) {
  return (
    <DropdownMenu.Item
      disabled={disabled}
      asChild={href != null}
      onSelect={(e) => {
        // 링크 항목은 기본 동작(이동)을 막지 않음 — 메뉴는 Radix 가 닫음.
        if (href != null) return;
        // 예전엔 항상 preventDefault 로 닫힘을 막아, 고른 뒤에도 메뉴(와 body 의 pointer-events:none)가
        // 남는 경우가 있었음 → 기본은 닫고, 필요한 곳만 keepOpen.
        if (keepOpen) e.preventDefault();
        onSelect?.();
      }}
      className={cn(
        // 모바일에서는 시각 40px → hit area 44px 로 확장(tap-target). 데스크탑은 컴팩트 유지.
        "pressable tap-target flex items-center gap-2.5 px-3 h-10 rounded-[var(--radius-sm)]",
        "text-body-s outline-none select-none cursor-pointer",
        "data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed",
        tone === "danger"
          ? "text-[var(--color-danger)] data-[highlighted]:bg-[color-mix(in_oklab,var(--color-danger)_14%,transparent)]"
          : "text-[var(--color-text-2)] data-[highlighted]:bg-[var(--color-elevated)] data-[highlighted]:text-[var(--color-text)]",
      )}
    >
      {href != null ? (
        // 모양은 위 Item 의 className 이 그대로 합쳐짐 — 여기서 h-full 을 주면 h-10 을 덮어 22px 로 찌그러졌음
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      ) : (
        children
      )}
    </DropdownMenu.Item>
  );
}

export function MenuSeparator() {
  return (
    <DropdownMenu.Separator className="h-px my-1 bg-[var(--color-line)]" />
  );
}
