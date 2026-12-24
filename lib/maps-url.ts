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
  "maps.google.co.kr",
  "www.google.co.jp",
  "google.co.jp",
  "maps.google.co.jp",
  "consent.google.com",
  // 아이폰 기본 지도
  "maps.apple.com",
  "maps.apple",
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
  return /https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.|maps\.apple(?:\.com)?[/?])/i.test(text.trim());
}

export type ParsedMapsPlace = { name: string | null; lat: number | null; lng: number | null; /** 앱 공유 링크의 "이름, 주소" 에서 주소 쪽 */ address?: string };

// "100%과일" 처럼 % 가 그대로 든 이름에서 멈추지 않게
const safeDecode = (s: string) =>
  s.replace(/(?:%[0-9a-f]{2})+/gi, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });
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
  if (u.hostname === "maps.apple.com") return parseApple(u);
  // 폰 앱의 공유 링크는 /maps 없이 maps.google.com?q=이름, 주소&ftid=… 로도 풀림
  const onMaps = u.hostname.startsWith("maps.google.") && /^\/?$/.test(u.pathname);
  if (!/google\./.test(u.hostname) || !(u.pathname.startsWith("/maps") || onMaps)) return null;

  let name: string | null = null;
  let lat: number | null = null;
  let lng: number | null = null;
  let address: string | undefined;

  const placeMatch = /\/maps\/place\/([^/]+)/.exec(u.pathname);
  if (placeMatch) name = safeDecode(placeMatch[1].replace(/\+/g, " ")).trim() || null;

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
      // "一蘭 道頓堀店, 〒542-0071 大阪府…" — 이름은 첫 쉼표(또는 우편번호) 앞까지만
      const m = /^(.+?)\s*(?:[,，]\s*(?=\S)|(?=〒))(.+)$/.exec(q.trim());
      if (m && !name) address = m[2].trim().slice(0, 300);
      name ??= m ? m[1] : q.trim();
    }
  }

  lat = validLat(lat);
  lng = validLng(lng);
  if (!name && (lat == null || lng == null)) return null;
  // 이름이 "35.69,139.70" 같은 좌표 문자열이면 이름 없음 처리
  if (name && /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(name)) name = null;
  return { name, lat, lng, ...(address ? { address } : {}) };
}

/** Apple 지도 — /place?name=…&coordinate=34.6,135.5&address=… 또는 예전 /?q=…&ll=34.6,135.5&address=… */
function parseApple(u: URL): ParsedMapsPlace | null {
  const at = (k: string) => /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(u.searchParams.get(k) ?? "");
  const c = at("coordinate") ?? at("ll") ?? at("q");
  const lat = validLat(num(c?.[1]));
  const lng = validLng(num(c?.[2]));
  const name = (u.searchParams.get("name") ?? (at("q") ? "" : (u.searchParams.get("q") ?? ""))).trim() || null;
  const address = u.searchParams.get("address")?.trim().slice(0, 300);
  if (!name && (lat == null || lng == null)) return null;
  return { name, lat, lng, ...(address ? { address } : {}) };
}

// 붙여넣은 글에서 지도 링크들 — 한 줄 입력칸은 줄바꿈을 지워 링크가 붙어 오기도 함("…/abchttps://…")
export function extractMapsUrls(text: string): string[] {
  const urls = [...text.matchAll(/https?:\/\/\S+?(?=https?:\/\/|\s|$)/g)].map((m) => m[0]);
  return [...new Set(urls.filter((u) => looksLikeMapsUrl(u)))];
}
