// 좋았던 곳 추천 — 다녀와서 별점을 준 곳을 골라 친구에게 보낼 글로.
import type { TripDetail } from "@/lib/hooks/trip-data/core";
import { mapLink } from "@/lib/day-share";
import { placeLabel } from "@/lib/place-label";

type Place = TripDetail["places"][number];
export type Favorite = { place: Place; rating: number | null; times: number; /** 내가 남긴 메모 (가장 최근 방문) */ memo: string | null };

const GROUPS = [
  { title: "먹을 곳", is: (c: string | null) => c === "food" },
  { title: "카페", is: (c: string | null) => c === "cafe" },
  { title: "가 볼 곳", is: () => true },
];

/** 다녀온 곳을 별점 높은 순 → 여러 번 간 순으로. 숙소(내 집 주소)와 별로였던 곳(2점 이하)은 뺌 */
export function favorites(trip: Pick<TripDetail, "places" | "days">): Favorite[] {
  const byId = new Map(trip.places.map((p) => [p.id, p]));
  const out = new Map<number, Favorite>();
  for (const d of trip.days) {
    for (const it of d.items) {
      const place = byId.get(it.placeId);
      if (!it.visitedAt || !place || place.category === "stay") continue;
      const cur = out.get(place.id) ?? { place, rating: null, times: 0, memo: null };
      cur.times++;
      if (it.rating != null) cur.rating = Math.max(cur.rating ?? 0, it.rating);
      if (it.memo?.trim()) cur.memo = it.memo.trim();
      out.set(place.id, cur);
    }
  }
  return [...out.values()].filter((f) => f.rating == null || f.rating > 2).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.times - a.times);
}

export function recommendText(title: string, picks: Favorite[], withMemo: boolean): string {
  const left = new Set(picks);
  const blocks: string[] = [];
  for (const g of GROUPS) {
    const list = picks.filter((f) => left.has(f) && g.is(f.place.category));
    if (!list.length) continue;
    list.forEach((f) => left.delete(f));
    blocks.push(
      [
        `[${g.title}]`,
        ...list.flatMap((f) => [
          `• ${placeLabel(f.place)}${f.rating ? ` ${"★".repeat(f.rating)}` : ""}${f.times > 1 ? ` (${f.times}번 감)` : ""}`,
          ...(withMemo && f.memo ? [`  ${f.memo.replace(/\s*\n\s*/g, " / ")}`] : []),
          ...[mapLink(f.place) ?? f.place.address].filter(Boolean).map((x) => `  ${x}`),
        ]),
      ].join("\n"),
    );
  }
  return [`${title} — 좋았던 곳`, ...blocks].join("\n\n");
}
