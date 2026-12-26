// 넣으려는 곳이 이미 담아 둔 곳인지 — 확실할 때만 (구글 장소 id·링크가 같거나, 이름이 똑같고 멀지 않음).
import { haversineKm } from "@/lib/geo";

type Known = { name: string; alias?: string | null; link?: string | null; googlePlaceId?: string | null; lat: number | null; lng: number | null };

// 이름 없는 핀, 서버가 좌표로 만든 짧은 링크(같은 건물의 다른 가게와 겹침)는 근거가 못 됨
const PIN = /^(?:표시된 위치|고정된 위치|내 위치|dropped pin|marked location|my location|ドロップされたピン|指定した地点)$/i;
const MADE_LINK = /\/maps\/search\/\?api=1&query=/;

export function findSame<P extends Known>(places: P[], x: { name: string; link?: string | null; googlePlaceId?: string | null; lat?: number | null; lng?: number | null }): P | undefined {
  const name = PIN.test(x.name.trim()) ? "" : x.name.trim();
  const link = x.link && !MADE_LINK.test(x.link) ? x.link : null;
  const at = x.lat != null && x.lng != null ? { lat: x.lat, lng: x.lng } : null;
  // 이름이 같아도 멀거나, 넣으려는 곳만 위치를 알면(이름만 적어 둔 '스타벅스') 다른 지점일 수 있음
  const near = (p: P) => !at || (haversineKm(p, at) ?? 9) < 0.3;
  const other = (p: P) => !!x.googlePlaceId && !!p.googlePlaceId && p.googlePlaceId !== x.googlePlaceId;
  return (
    places.find((p) => !!x.googlePlaceId && p.googlePlaceId === x.googlePlaceId) ??
    places.find((p) => !other(p) && ((!!link && p.link === link) || (!!name && (p.name === name || p.alias === name) && near(p))))
  );
}
