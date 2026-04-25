// className 헬퍼 — RN 은 tailwind-merge 가 className 충돌 (예: bg-app vs bg-cyan)
// 을 마지막-우선으로 해결. NativeWind 도 이를 권장.
export function cn(
  ...inputs: Array<string | false | null | undefined>
): string {
  return inputs.filter(Boolean).join(" ");
}
