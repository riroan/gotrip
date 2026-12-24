// 데이터를 기다리는 동안의 뼈대 — 느린 통신에서 버튼을 눌러도 1초 가까이 아무 변화가 없어 보이던 것.
export function PageLoading({ blocks = 3 }: { blocks?: number }) {
  const bar = "rounded-[var(--radius-sm)] bg-[var(--color-elevated)] animate-pulse";
  return (
    <div className="flex-1 px-5 pt-6 pb-28 max-w-md mx-auto w-full" aria-busy="true" aria-label="불러오는 중">
      <div className={`${bar} h-7 w-32 mb-8`} />
      <div className="space-y-3">
        {Array.from({ length: blocks }, (_, i) => (
          <div key={i} className="rounded-[var(--radius-lg)] border border-[var(--color-line)] p-4 space-y-3">
            <div className={`${bar} h-3.5 w-20`} />
            <div className={`${bar} h-6 w-40`} />
          </div>
        ))}
      </div>
    </div>
  );
}
