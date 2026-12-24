import { cn } from "@/lib/utils";

// 공통 빈 상태 컴포넌트. 이모지 대신 기하 도형 블룸 + 행동 유도 카피.
export function EmptyState({
  title,
  description,
  action,
  className,
  icon,
  compact,
  aboveTabBar,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  /** 가운데 아이콘 (기본: 지도 핀) — 탭 성격에 맞게 */
  icon?: React.ReactNode;
  /** 입력칸이 함께 있는 빈 상태 — 위아래 여백·그림을 줄여 키보드가 떠도 입력칸이 보이게 */
  compact?: boolean;
  /** 아래에 탭 바가 떠 있는 화면(여행 안) — 끝까지 내려도 마지막 버튼이 탭 바에 가리지 않게 */
  aboveTabBar?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex-1 flex flex-col items-center justify-center text-center px-6",
        compact ? "py-6" : "py-12",
        aboveTabBar && "pb-[calc(88px+env(safe-area-inset-bottom))] md:pb-12",
        className,
      )}
    >
      <div
        aria-hidden
        className={cn("relative flex items-center justify-center", compact ? "-my-3 mb-0 w-20 h-20 scale-[0.7]" : "mb-6 w-20 h-20")}
      >
        {/* 3 Day 컬러 도트 — 브랜드 마크 확대판 */}
        <span className="absolute w-4 h-4 rounded-full bg-[var(--color-cyan)]/60 blur-[0.5px] left-1 top-3" />
        <span className="absolute w-4 h-4 rounded-full bg-[var(--color-violet)]/60 blur-[0.5px] top-0 right-3" />
        <span className="absolute w-4 h-4 rounded-full bg-[var(--color-amber)]/60 blur-[0.5px] bottom-2 right-0" />
        <span className="relative w-12 h-12 rounded-full bg-[var(--color-surface)] border border-[var(--color-line-2)] flex items-center justify-center">
          {icon ?? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-5 h-5 text-[var(--color-text-3)]"
              aria-hidden
            >
              <path
                d="M12 21c-4 0-7-4-7-8a7 7 0 1 1 14 0c0 4-3 8-7 8Z"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <circle
                cx="12"
                cy="11"
                r="2.5"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          )}
        </span>
      </div>
      <h2 className="text-heading font-bold mb-2 tracking-tight">
        {title}
      </h2>
      {description && (
        <p className="text-body-s text-[var(--color-text-3)] max-w-xs leading-relaxed mb-6">
          {description}
        </p>
      )}
      {action}
    </div>
  );
}
