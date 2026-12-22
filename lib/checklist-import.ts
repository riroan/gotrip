// 지난 여행 체크리스트 가져오기 — 이미 있는 항목(대소문자·공백 무시 같은 텍스트)은 건너뜀.
type Item = { text: string; category: string | null };

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function pickItemsToImport<T extends Item>(existing: Item[], source: T[]): T[] {
  const seen = new Set(existing.map((i) => norm(i.text)));
  const out: T[] = [];
  for (const it of source) {
    const k = norm(it.text);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  return out;
}

/** "우유, 계란, 빵" → 세 항목. 숫자 사이 쉼표("1,000엔")는 그대로 */
export const splitQuickAdd = (text: string): string[] =>
  text
    .split(/(?<!\d)[,，、]|[,，、](?!\d)/)
    .map((t) => t.trim())
    .filter(Boolean);

/**
 * 적은 것들을 목록에 넣을 때 — 산 적 있는 건 새로 만들지 않고 되살리고, 이미 있는 건 건너뜀.
 * 한 달이면 우유·생수를 매주 사니 같은 항목이 계속 쌓이던 것.
 */
export function planQuickAdd<T extends { id: number; text: string; done: boolean }>(
  texts: string[],
  existing: T[],
): { create: string[]; reopen: T[]; already: T[] } {
  const out = { create: [] as string[], reopen: [] as T[], already: [] as T[] };
  const seen = new Set<string>();
  for (const t of texts) {
    const k = norm(t);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const same = existing.filter((x) => norm(x.text) === k);
    const open = same.find((x) => !x.done);
    const bought = same.find((x) => x.done && x.id > 0); // 아직 저장 전(음수 id)이면 되살릴 대상이 없음
    if (open) out.already.push(open);
    else if (bought) out.reopen.push(bought);
    else out.create.push(t);
  }
  return out;
}
