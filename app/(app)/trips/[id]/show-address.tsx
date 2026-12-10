"use client";

import { CarTaxiFront } from "lucide-react";
import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";

// 택시 기사·현지인에게 화면을 보여주는 용도 — 흰 바탕에 아주 큰 글씨로 장소 이름·주소.
// 현지어 이름/주소(Google 장소 정보)가 그대로 보이므로 말이 안 통해도 됨. 아무 데나 누르면 닫힘.
export function AddressScreen({
  open,
  onOpenChange,
  name,
  address,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  name: string;
  address: string | null;
  children?: React.ReactNode; // Trigger (선택)
}) {
  // 기사님이 읽는 동안 화면이 꺼지지 않게 (Wake Lock 지원 브라우저만, 실패는 무시)
  useEffect(() => {
    if (!open || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    navigator.wakeLock
      .request("screen")
      .then((l) => {
        if (cancelled) void l.release();
        else lock = l;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      void lock?.release().catch(() => {});
    };
  }, [open]);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {children}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-white" onClick={(e) => e.stopPropagation()} />
        <Dialog.Content
          aria-describedby={undefined}
          // Portal 이어도 React 이벤트는 부모(장소 행 → 편집 시트)로 버블 → 차단
          onClick={(e) => {
            e.stopPropagation();
            onOpenChange(false);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            "fixed inset-0 z-[61] bg-white text-black flex flex-col justify-center gap-6 px-6",
            "pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]",
            "select-text cursor-pointer",
          )}
        >
          <Dialog.Title className="text-4xl font-extrabold leading-tight break-words">{name}</Dialog.Title>
          {address && <p className="text-3xl font-semibold leading-snug break-words">{address}</p>}
          <p className="text-body text-neutral-500">화면을 누르면 닫혀</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ShowAddressButton({
  name,
  address,
  className,
  label = (
    <>
      <CarTaxiFront aria-hidden className="w-4 h-4 mr-1 shrink-0" />
      주소 크게 보기
    </>
  ),
}: {
  name: string;
  address: string | null;
  className?: string;
  label?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <AddressScreen open={open} onOpenChange={setOpen} name={name} address={address}>
      <Dialog.Trigger asChild>
        <button type="button" className={cn("inline-flex items-center justify-center", className)} onClick={(e) => e.stopPropagation()}>
          {label}
        </button>
      </Dialog.Trigger>
    </AddressScreen>
  );
}
