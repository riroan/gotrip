// 적다 만 장소 메모 — booking-draft 와 같은 까닭. 한 번에 하나만 적으므로 마지막 하나만 기억.
type Kept = { at: number; id: number; base: string; text: string };

const KEY = "gotrip:memo-draft";
const KEEP_MS = 24 * 3600_000;

/** 이 장소 것이고, 그사이 메모가 안 바뀌었을 때만 (바뀌었으면 옛 글로 덮지 않음) */
export function parseMemo(raw: string | null, id: number, base: string, now: number): string | null {
  try {
    const k = JSON.parse(raw ?? "null") as Kept;
    return k.id === id && k.base === base && now - k.at < KEEP_MS && typeof k.text === "string" && k.text.trim() !== base.trim() ? k.text : null;
  } catch {
    return null;
  }
}

export function readMemoDraft(id: number, base: string): string | null {
  try {
    return parseMemo(localStorage.getItem(KEY), id, base, Date.now());
  } catch {
    return null;
  }
}

/** text 가 null 이거나 그대로면 지움 (다른 장소를 열어 본 것만으로 적다 만 걸 지우지 않음) */
export function keepMemoDraft(id: number, base: string, text: string | null) {
  try {
    if (text === null || text.trim() === base.trim()) {
      if ((JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null)?.id === id) localStorage.removeItem(KEY);
    } else localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), id, base, text } satisfies Kept));
  } catch {
    /* 저장소가 막힌 브라우저 */
  }
}
