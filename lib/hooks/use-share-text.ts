"use client";

// 텍스트 공유 — iOS 공유 시트(카카오톡 등), 지원 안 하는 브라우저는 클립보드 복사 + 토스트.
import { useCallback } from "react";
import { useToast } from "@/lib/toast";

type ShareOpts = { title: string; text: string; copied: string; copiedDescription?: string };

export function useShareText() {
  const { show } = useToast();
  return useCallback(
    async (opts: ShareOpts) => {
      const send = async (retry: boolean) => {
        const again = () =>
          show({
            variant: "info",
            title: "보낼 준비가 됐어",
            description: "한 번 더 눌러 줘",
            duration: 15000,
            action: { label: "보내기", onClick: () => void send(false) },
          });
        // 서버 응답이 느리면(링크 만들기) 누른 지 오래돼 브라우저가 막음(NotAllowedError) — 예전엔 말없이 끝났음
        const blocked = (e: unknown) => retry && e instanceof DOMException && e.name === "NotAllowedError";
        if (navigator.share) {
          try {
            await navigator.share({ title: opts.title, text: opts.text });
          } catch (e) {
            if (blocked(e)) again();
            /* 나머지는 사용자가 공유 시트를 닫은 것 */
          }
          return;
        }
        try {
          await navigator.clipboard.writeText(opts.text);
          show({ variant: "success", title: opts.copied, description: opts.copiedDescription });
        } catch (e) {
          if (blocked(e)) again();
          else show({ variant: "error", title: "복사하지 못했어" });
        }
      };
      await send(true);
    },
    [show],
  );
}
