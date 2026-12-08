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
