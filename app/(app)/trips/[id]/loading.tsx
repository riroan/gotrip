// 여행 상세 로딩 스켈레톤 — 느린 로밍 환경에서 탭 직후 빈 화면 대신 구조를 먼저 보여줌.
export default function TripLoading() {
  const bar = "rounded-[var(--radius-sm)] bg-[var(--color-elevated)] animate-pulse";
  return (
    <div className="flex-1 flex flex-col" aria-busy="true" aria-label="불러오는 중">
      <div className="px-5 pt-4 pb-4 border-b border-[var(--color-line)]">
        <div className="flex items-center gap-3 mb-3">
          <div className={`${bar} w-10 h-10`} />
          <div className="flex-1 space-y-2">
            <div className={`${bar} h-5 w-40`} />
            <div className={`${bar} h-3 w-28`} />
          </div>
        </div>
        <div className="flex gap-2">
          <div className={`${bar} h-6 w-16`} />
          <div className={`${bar} h-6 w-20`} />
        </div>
      </div>
      <div className={`${bar} h-[220px] rounded-none`} />
      <div className="px-5 pt-5 space-y-3">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-[var(--radius-xl)] border border-[var(--color-line)] p-3 space-y-2">
            <div className={`${bar} h-4 w-32`} />
            <div className={`${bar} h-14 w-full`} />
            <div className={`${bar} h-14 w-full`} />
          </div>
        ))}
      </div>
    </div>
  );
}
