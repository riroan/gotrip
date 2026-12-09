import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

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
