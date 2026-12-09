import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// globals.css @theme 의 --text-* 타이포 스케일을 tailwind-merge 에 알려줌 — 모르면 text-micro 를 색으로
// 보고 같은 요소의 text-[var(--color-…)] 와 충돌시켜 둘 중 하나를 지워버림.
const twMerge = extendTailwindMerge({
  extend: {
    theme: { text: ["micro", "caption", "body-s", "body", "title", "heading", "display"] },
  },
});

// Tailwind + clsx 관용 헬퍼. 앞으로 컴포넌트에서 계속 쓸 것.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

// 렌더 직전 한 번 더 — 예전에 저장된 비정상 링크(javascript: 등)는 링크로 안 그림.
export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}
