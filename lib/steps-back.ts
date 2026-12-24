/**
 * 그 화면이 몇 칸 뒤에 있는지 (없으면 0). 지금 화면과 그 아래 화면(여행 → 편집)은 건너뜀.
 * Navigation API 가 없는 브라우저는 모른다고 봄.
 */
export function stepsBack(paths: (string | null)[], index: number, target: string): number {
  const here = paths[index];
  for (let i = index - 1; i >= 0; i--) {
    const p = paths[i];
    if (p === target) return index - i;
    if (!p || !here || (p !== here && !p.startsWith(here + "/"))) return 0;
  }
  return 0;
}
