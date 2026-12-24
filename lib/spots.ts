import { dateFormat } from "@/lib/intl";
// 잠깐 기억해 둘 곳 — 자전거 세운 곳·짐 맡긴 로커. 장소 목록을 어지럽히지 않게 이 기기에만 저장하고
// 찾으면 지움. (계속 남길 가게는 장소로 저장)
export type SpotKind = "bike" | "locker";
export type Spot = { kind: SpotKind; lat: number; lng: number; accuracy: number; /** ISO */ at: string; memo: string };

export function parseSpots(raw: string | null | undefined): Spot[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter(
      (s): s is Spot =>
        !!s && (s.kind === "bike" || s.kind === "locker") && Number.isFinite(s.lat) && Number.isFinite(s.lng) && !Number.isNaN(Date.parse(s.at)),
    );
  } catch {
    return [];
  }
}

/** 종류마다 하나 — 다시 세우면 새 위치로 바뀜 */
export const putSpot = (list: Spot[], s: Spot): Spot[] => [...list.filter((x) => x.kind !== s.kind), s];

export function agoLabel(at: string, now: Date): string {
  const min = Math.max(0, Math.floor((now.getTime() - Date.parse(at)) / 60_000));
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`;
  return `${Math.floor(min / (24 * 60))}일 전`;
}

/** 로커에 맡긴 뒤 자정을 몇 번 넘겼는지 (여행지 시간) — 일본 코인로커는 보통 날짜가 바뀌면 하루치가 더 붙음 */
export function nightsSince(at: string, now: Date, timezone: string): number {
  const day = (d: Date) => Date.parse(`${dateFormat("en-CA", { timeZone: timezone }).format(d)}T00:00:00Z`) / 86_400_000;
  return Math.max(0, day(now) - day(new Date(at)));
}
