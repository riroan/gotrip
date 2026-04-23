// Week 1 스텁. "여행 없음" 빈 상태만 표시.
// Week 2에서 Trip CRUD 구현 시 실제 리스트·FAB·신규 생성 플로우 추가.
export default function HomePage() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
      <div className="text-5xl mb-4">🧳</div>
      <h1 className="text-xl font-bold mb-2">아직 여행이 없어</h1>
      <p className="text-sm text-[color:var(--color-fg-muted)] max-w-xs">
        Week 1 스캐폴드 상태. Week 2에서 Trip 생성 플로우가 들어가면 여기서 시작할 수 있게 돼.
      </p>
    </div>
  );
}
