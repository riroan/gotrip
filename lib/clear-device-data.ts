import type { QueryClient } from "@tanstack/react-query";

export const QUERY_CACHE_KEY = "gotrip-query-cache-v1";

// 자전거·로커 위치(gotrip:spots)나 쓰다 만 메모(notes-draft)는 여기에만 있어서 지우면 되돌릴 수 없음 — 남김
const PRIVATE_KEYS = /^gotrip:(search-recent:|created-items$)/;
export const isPrivateKey = (key: string) => PRIVATE_KEYS.test(key);

/** 오프라인에서 저장했는데 아직 서버에 못 올린 것 수 */
export const unsentCount = (client: QueryClient) =>
  client.getMutationCache().getAll().filter((m) => m.state.status === "pending").length;

/**
 * 직접 로그아웃할 때 이 기기에 저장된 여행 사본을 지움 (숙소 주소·예약번호가 7일간 남아 있었음).
 * 세션이 저절로 끊긴 경우엔 안 부름 — 오프라인에서 적어 둔 저장 대기분이 다시 로그인하면 올라가야 해서.
 * 페이지·API 캐시는 로그인 화면에서 서비스워커가 지움 (sw-register).
 */
export async function clearDeviceData(client: QueryClient): Promise<void> {
  client.clear(); // 먼저 비워야 persister 가 옛 내용을 다시 쓰지 않음
  try {
    for (const k of Object.keys(localStorage)) if (isPrivateKey(k)) localStorage.removeItem(k);
  } catch {
    // 저장소 접근이 막힌 브라우저 — 지울 것도 없음
  }
  const { del } = await import("idb-keyval");
  await del(QUERY_CACHE_KEY).catch(() => undefined);
}
