// 구글 지도 링크 → 장소 이름·좌표 (Places API 호출 없이 URL 만 파싱, 비용 0).
// 지원: /maps/place/<이름>/@lat,lng… (+ !3d<lat>!4d<lng> 정밀 좌표), ?q=lat,lng / ?q=<이름>,
//       consent.google.com?continue=<원래 URL>. 단축 링크(maps.app.goo.gl)는 서버가 리다이렉트를 따라감.

// SSRF 방지 — 서버가 따라가도 되는 호스트만
const ALLOWED_HOSTS = [
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "www.google.com",
  "google.com",
  "www.google.co.kr",
  "google.co.kr",
  "consent.google.com",
];

export function isAllowedMapsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && ALLOWED_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

export function looksLikeMapsUrl(text: string): boolean {
  return /https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.)/i.test(text.trim());
}

export type ParsedMapsPlace = { name: string | null; lat: number | null; lng: number | null };

const num = (s: string | undefined) => {
  const n = s == null ? NaN : Number(s);
  return Number.isFinite(n) ? n : null;
};
const validLat = (n: number | null) => (n != null && n >= -90 && n <= 90 ? n : null);
const validLng = (n: number | null) => (n != null && n >= -180 && n <= 180 ? n : null);

export function parseMapsUrl(raw: string): ParsedMapsPlace | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  // EU 동의 페이지 경유 → 원래 URL
  if (u.hostname === "consent.google.com") {
    const cont = u.searchParams.get("continue");
    return cont ? parseMapsUrl(cont) : null;
  }
  if (!/google\./.test(u.hostname) || !u.pathname.startsWith("/maps")) return null;

  let name: string | null = null;
  let lat: number | null = null;
  let lng: number | null = null;

  const placeMatch = /\/maps\/place\/([^/]+)/.exec(u.pathname);
  if (placeMatch) name = decodeURIComponent(placeMatch[1].replace(/\+/g, " ")).trim() || null;

  // 장소 자체 좌표 (!3d<lat>!4d<lng>) 가 화면 중심(@lat,lng) 보다 정확
  const precise = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(raw);
  const center = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(u.pathname);
  if (precise) {
    lat = num(precise[1]);
    lng = num(precise[2]);
  } else if (center) {
    lat = num(center[1]);
    lng = num(center[2]);
  }

  const q = u.searchParams.get("q") ?? u.searchParams.get("query");
  if (q) {
    const coord = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q);
    if (coord) {
      lat ??= num(coord[1]);
      lng ??= num(coord[2]);
    } else {
      name ??= q.trim();
    }
  }

  lat = validLat(lat);
  lng = validLng(lng);
  if (!name && (lat == null || lng == null)) return null;
  // 이름이 "35.69,139.70" 같은 좌표 문자열이면 이름 없음 처리
  if (name && /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(name)) name = null;
  return { name, lat, lng };
}

// 붙여넣은 글에서 구글 지도 링크들 — 한 줄 입력칸은 줄바꿈을 지워 링크가 붙어 오기도 함("…/abchttps://…")
export function extractMapsUrls(text: string): string[] {
  const urls = [...text.matchAll(/https?:\/\/\S+?(?=https?:\/\/|\s|$)/g)].map((m) => m[0]);
  return [...new Set(urls.filter((u) => looksLikeMapsUrl(u)))];
}
