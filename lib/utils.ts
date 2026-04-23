import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Tailwind + clsx 관용 헬퍼. 앞으로 컴포넌트에서 계속 쓸 것.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
