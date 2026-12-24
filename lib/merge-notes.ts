// 메모를 고치는 사이(또는 저장 안 한 초안이 남은 채로) 다른 데서 메모가 바뀌었을 때 — 줄 단위로 합침.
const nameOf = (l: string) => /^\s*([^:：]{1,24})[:：]/.exec(l)?.[1].replace(/\s+/g, "") ?? null;

/** base: 고치기 시작할 때의 메모, mine: 내가 고친 것, theirs: 지금 저장된 메모 */
export function mergeNotes(base: string, mine: string, theirs: string): string {
  if (theirs === base || theirs === mine) return mine;
  if (mine === base) return theirs;
  const [b, t] = [base.split("\n"), theirs.split("\n")];
  const out = mine.split("\n");
  const inBase = new Set(b);
  const inTheirs = new Set(t);
  // 저쪽에서 새로 쓰거나 고친 줄
  for (const line of t) {
    if (!line.trim() || inBase.has(line) || out.includes(line)) continue;
    const name = nameOf(line);
    const same = name == null ? -1 : out.findIndex((l) => nameOf(l) === name);
    // 같은 이름의 줄을 나는 안 건드렸으면 저쪽 것으로, 나도 고쳤으면 둘 다 남김
    if (same >= 0 && inBase.has(out[same]) && !inTheirs.has(out[same])) out[same] = line;
    else out.splice(same >= 0 ? same + 1 : out.length, 0, line);
  }
  // 저쪽에서 지웠고 나는 안 건드린 줄
  return out.filter((l) => !l.trim() || !inBase.has(l) || inTheirs.has(l)).join("\n");
}
