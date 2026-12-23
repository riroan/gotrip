// 하루 일정을 카톡·메시지로 보낼 글 — 동행·가족에게 "오늘 여기 가". 장소마다 지도 링크(좌표 있으면).
import { haversineKm } from "@/lib/geo";
import { placeLabel } from "@/lib/place-label";
import { addMinutes } from "@/lib/time-order";
import { cashOnly } from "@/lib/weekday-notes";

type Item = { placeId: number; startTime: string | null; durationMin: number | null; memo: string | null };
type Place = { id: number; name: string; alias: string | null; address: string | null; lat: number | null; lng: number | null; googlePlaceId: string | null; notes?: string | null };

/** 받은 사람이 눌러서 여는 구글 지도 링크 — 좌표가 없으면 null */
export function mapLink(p: Pick<Place, "lat" | "lng" | "googlePlaceId">): string | null {
  if (p.lat == null || p.lng == null) return null;
  const q = new URLSearchParams({ api: "1", query: `${p.lat},${p.lng}` });
  if (p.googlePlaceId) q.set("query_place_id", p.googlePlaceId);
  return `https://www.google.com/maps/search/?${q.toString()}`;
}

const MAX_STOPS = 10; // 구글 링크: 출발 + 경유 + 도착. 앱은 경유 9곳까지, 폰 브라우저는 3곳까지

/** 하루에 갈 곳을 순서대로 이은 구글 지도 길찾기 — 좌표 있는 곳이 둘은 있어야. 다 걸을 만하면 걷기로 */
export function dayRouteLink(places: (Pick<Place, "lat" | "lng"> | undefined)[]): string | null {
  const pts = places.filter((p) => p?.lat != null && p.lng != null).slice(0, MAX_STOPS) as { lat: number; lng: number }[];
  if (pts.length < 2) return null;
  const at = (p: { lat: number; lng: number }) => `${p.lat},${p.lng}`;
  const q = new URLSearchParams({ api: "1", origin: at(pts[0]), destination: at(pts[pts.length - 1]) });
  if (pts.length > 2) q.set("waypoints", pts.slice(1, -1).map(at).join("|"));
  if (pts.every((p, i) => i === 0 || (haversineKm(pts[i - 1], p) ?? Infinity) <= 2)) q.set("travelmode", "walking");
  return `https://www.google.com/maps/dir/?${q.toString()}`;
}

export function dayShareText(opts: {
  tripTitle: string;
  dayNumber: number;
  dateLabel: string;
  /** 하루 이름 */
  dayTitle?: string | null;
  items: Item[];
  placeById: Map<number, Place>;
  /** 그날 예약 (항공 출발·도착, 체크인·아웃) — 맨 위에 */
  events?: { time: string; label: string; title: string }[];
  /** 예보 한 줄 ("🌧️ 8°/6°") — 있으면 제목 끝에 */
  weather?: string;
}): string {
  const lines = [`${opts.tripTitle} · Day ${opts.dayNumber} ${opts.dateLabel}${opts.weather ? ` ${opts.weather}` : ""}`, ...(opts.dayTitle ? [opts.dayTitle] : []), ""];
  for (const e of opts.events ?? []) lines.push(`[${e.label}] ${e.time} ${e.title}`);
  if (opts.events?.length) lines.push("");
  opts.items.forEach((it, i) => {
    const p = opts.placeById.get(it.placeId);
    if (!p) return;
    const end = it.startTime && it.durationMin ? addMinutes(it.startTime, it.durationMin) : null;
    const time = it.startTime ? `${it.startTime}${end ? `–${end}` : ""} ` : "";
    lines.push(`${i + 1}. ${time}${placeLabel(p)}${cashOnly(p.notes ?? null) ? " (현금만)" : ""}`);
    if (it.memo?.trim()) lines.push(`   ${it.memo.trim()}`);
    const where = mapLink(p) ?? p.address;
    if (where) lines.push(`   ${where}`);
  });
  const route = dayRouteLink(opts.items.map((it) => opts.placeById.get(it.placeId)));
  if (route) lines.push("", `전체 동선: ${route}`);
  return lines.join("\n").trim();
}
