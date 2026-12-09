"use client";

// 텍스트 공유 — iOS 공유 시트(카카오톡 등), 지원 안 하는 브라우저는 클립보드 복사 + 토스트.
import { useCallback } from "react";
import { useToast } from "@/lib/toast";

export function useShareText() {
  const { show } = useToast();
  return useCallback(
    async (opts: { title: string; text: string; copied: string; copiedDescription?: string }) => {
      if (navigator.share) {
        try {
          await navigator.share({ title: opts.title, text: opts.text });
        } catch {
          /* 사용자가 공유 시트를 닫음 */
        }
        return;
      }
      try {
        await navigator.clipboard.writeText(opts.text);
        show({ variant: "success", title: opts.copied, description: opts.copiedDescription });
      } catch {
        show({ variant: "error", title: "복사 실패" });
      }
    },
    [show],
  );
}
