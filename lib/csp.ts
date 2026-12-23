// 콘텐츠 보안 정책(CSP) — 화면에 스크립트가 몰래 심겨도(XSS) 실행되지 않게.
// 요청마다 새로 만든 nonce 가 붙은 스크립트와, 그 스크립트가 불러온 것('strict-dynamic')만 돌아감.
// 'unsafe-eval'·blob: 은 Google 지도 안내대로 (developers.google.com/maps/documentation/javascript/content-security-policy).
// https: 는 strict-dynamic 을 모르는 옛 브라우저용 — 아는 브라우저는 무시함.
const BASE = "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";

export const pageCsp = (nonce: string) =>
  `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-eval' blob:; worker-src 'self' blob:; ${BASE}`;

/** API 응답 — 실행될 스크립트가 아예 없음 */
export const API_CSP = `script-src 'none'; ${BASE}`;

export function newNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}
