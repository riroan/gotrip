"use client";

import { CarTaxiFront, Volume2 } from "lucide-react";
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
  onSpeak,
  lang,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  name: string;
  address: string | null;
  children?: React.ReactNode; // Trigger (선택)
  /** 회화 화면: 크게 보여주면서 바로 소리로도 (가이드 시트) */
  onSpeak?: () => void;
  /** 제목 텍스트의 언어 (일본어 등) — 스크린리더 발음 */
  lang?: string;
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
          <Dialog.Title lang={lang} className="text-4xl font-extrabold leading-tight break-words">{name}</Dialog.Title>
          {address && <p className="text-3xl font-semibold leading-snug break-words">{address}</p>}
          {onSpeak && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSpeak();
              }}
              className="self-start inline-flex items-center gap-2 h-12 px-5 rounded-full bg-black text-white text-lg font-semibold"
            >
              <Volume2 aria-hidden className="w-5 h-5" />
              소리로 들려주기
            </button>
          )}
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
