// Bearer 토큰을 자동 부착하는 fetch 래퍼.
// 토큰은 expo-secure-store 에 저장 (iOS Keychain).
//
// 개발 시 API base URL: Expo Go 가 떠 있는 Mac 의 LAN IP 를 자동 추출.
// EXPO_PUBLIC_API_URL 로 override 가능 (배포 / 다른 환경).
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";

const TOKEN_KEY = "gotrip_session_token";

export function resolveApiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit) return explicit.replace(/\/$/, "");

  // Expo Go / Dev Client 가 알려주는 호스트(URI) 에서 IP 를 빼고 3000 포트로 — Next.js dev.
  // 예: hostUri="192.168.0.9:8081" → "http://192.168.0.9:3000"
  const hostUri = Constants.expoConfig?.hostUri ?? Constants.linkingUri;
  if (hostUri) {
    const host = hostUri.split(":")[0]?.replace(/^https?:\/\//, "");
    if (host && host !== "localhost") return `http://${host}:3000`;
  }
  return "http://localhost:3000";
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Init = Omit<RequestInit, "body"> & {
  body?: unknown; // 자동 JSON.stringify
  // 인증 없이 호출 (로그인 등). 기본 false 라 토큰 없으면 401.
  noAuth?: boolean;
};

// 사용: api<TripDetail>("/api/trips/123") — 기본 GET. method/body 도 지원.
export async function api<T = unknown>(
  path: string,
  init: Init = {},
): Promise<T> {
  const base = resolveApiBaseUrl();
  const url = path.startsWith("http") ? path : `${base}${path}`;

  const headers = new Headers(init.headers ?? {});
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (!init.noAuth) {
    const token = await getToken();
    if (token) headers.set("authorization", `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...init,
    headers,
    body:
      init.body === undefined
        ? undefined
        : typeof init.body === "string"
          ? init.body
          : JSON.stringify(init.body),
  });

  // 401 = 토큰 무효 / 만료 — 호출자가 처리 (logout / 재로그인 유도).
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg =
      (body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : null) ?? res.statusText;
    throw new ApiError(msg, res.status, body);
  }

  // 204 No Content
  if (res.status === 204) return undefined as T;

  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) return (await res.json()) as T;
  return (await res.text()) as unknown as T;
}
