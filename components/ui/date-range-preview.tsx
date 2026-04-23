import { dayCountInclusive } from "@/lib/schemas/trip";

// 폼에서 시작/종료 찍는 즉시 "몇 박 몇 일" 피드백 주는 인라인 컴포넌트.
// Day 1 ~ Day N 범위도 같이.
export function DateRangePreview({
  startDate,
  endDate,
}: {
  startDate: string;
  endDate: string;
}) {
  if (!startDate || !endDate) {
    return (
      <div className="h-11 flex items-center px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-dashed border-[var(--color-line)]">
        <p className="text-[var(--text-caption)] text-[var(--color-text-4)]">
          시작·종료일 선택 시 여기에 자동 계산됨
        </p>
      </div>
    );
  }
  if (startDate > endDate) {
    return (
      <div className="h-11 flex items-center px-3 rounded-[var(--radius-md)] bg-[color-mix(in_oklab,var(--color-danger)_8%,transparent)] border border-[color-mix(in_oklab,var(--color-danger)_30%,transparent)]">
        <p className="text-[var(--text-caption)] text-[var(--color-danger)]">
          종료일이 시작일보다 빠를 수 없어
        </p>
      </div>
    );
  }

  const days = dayCountInclusive(startDate, endDate);
  const nights = Math.max(0, days - 1);

  return (
    <div className="h-11 flex items-center justify-between gap-3 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
      <span className="text-[var(--text-body-s)] font-bold text-[var(--color-text)]">
        <span className="text-[var(--color-cyan)]">{nights}박 {days}일</span>
      </span>
      <span className="font-mono text-[var(--text-micro)] tracking-wider text-[var(--color-text-3)] tabular-nums">
        Day 1 – Day {days}
      </span>
    </div>
  );
}
