import { cn } from "@/lib/utils";

// gotrip 로고 마크 — 디자인 시스템 v2 (assets/logos/brand-mark.svg 기준).
// 3개 컬러 도트 (Day 컬러 cyan / violet / amber) + "gotrip" wordmark.
// 크기 prop 없이 부모가 폰트 사이즈로 조정.
// - wordmark: extrabold, letter-spacing -0.03em (자산 SVG 와 동일)
// - 도트: 6×6, 1px gap (자산 SVG 비율 그대로 — 총 마크 높이 ~20px)
export function BrandMark({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-extrabold [letter-spacing:-0.03em]",
        className,
      )}
    >
      <span
        className="inline-flex flex-col gap-[1px] items-center"
        aria-hidden
      >
        <span className="block w-1.5 h-1.5 rounded-full bg-[var(--color-cyan)]" />
        <span className="block w-1.5 h-1.5 rounded-full bg-[var(--color-violet)]" />
        <span className="block w-1.5 h-1.5 rounded-full bg-[var(--color-amber)]" />
      </span>
      {/* leading-none: 폰트 line-height 영향 제거 → dot column 과 visual center 가 정확히 맞음. */}
      {showWordmark && <span className="leading-none">gotrip</span>}
    </span>
  );
}
