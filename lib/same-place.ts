// 넣으려는 곳이 이미 담아 둔 곳인지 — 확실할 때만 (구글 장소 id·링크가 같거나, 이름이 똑같고 멀지 않음).
import { haversineKm } from "@/lib/geo";

type Known = { name: string; alias?: string | null; link?: string | null; googlePlaceId?: string | null; lat: number | null; lng: number | null };

export function findSame<P extends Known>(places: P[], x: { name: string; link?: string | null; googlePlaceId?: string | null; lat?: number | null; lng?: number | null }): P | undefined {
  const name = x.name.trim();
  // 이름이 같아도 멀면 다른 지점. 어느 한쪽 위치를 모르면 이름만으로
  const near = (p: P) => (x.lat != null && x.lng != null ? (haversineKm(p, { lat: x.lat, lng: x.lng }) ?? 0) : 0) < 0.3;
  return (
    places.find((p) => !!x.googlePlaceId && p.googlePlaceId === x.googlePlaceId) ??
    places.find((p) => (!!x.link && p.link === x.link) || (!!name && (p.name === name || p.alias === name) && near(p)))
  );
}
