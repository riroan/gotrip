import { cn } from "@/lib/utils";

// gotrip 로고 마크. 3개 컬러 도트 (Day 컬러 로테이션) + wordmark.
// 크기 prop 없이 부모가 폰트 사이즈로 조정.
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
        "inline-flex items-center gap-2 font-bold tracking-tight",
        className,
      )}
    >
      <span
        className="inline-flex flex-col gap-[3px] items-center"
        aria-hidden
      >
        <span className="block w-1.5 h-1.5 rounded-full bg-[var(--color-cyan)]" />
        <span className="block w-1.5 h-1.5 rounded-full bg-[var(--color-violet)]" />
        <span className="block w-1.5 h-1.5 rounded-full bg-[var(--color-amber)]" />
      </span>
      {showWordmark && <span>gotrip</span>}
    </span>
  );
}
