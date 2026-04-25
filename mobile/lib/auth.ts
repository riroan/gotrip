// 인증 흐름 — Bearer 토큰 발급/저장/만료 관리.
// 서버: POST /api/auth/token (lib/auth/token/route.ts).
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, getToken, setToken, clearToken, ApiError } from "./api";

export type TokenResponse = {
  token: string;
  expiresInSec: number;
  user: { id: number; email: string };
};

export type SessionUser = TokenResponse["user"];

// 세션 캐시 키. 로그인/로그아웃 시 invalidate.
export const sessionKey = ["session"] as const;

export function useSession() {
  // 로컬 토큰만 확인. 토큰이 있으면 세션 있음으로 간주 (만료는 API 호출 시 401 로 자연 처리).
  // 추후 사용자 프로필 fetch 가 필요하면 여기서 GET /api/me 추가.
  return useQuery({
    queryKey: sessionKey,
    queryFn: async (): Promise<{ hasToken: boolean }> => {
      const t = await getToken();
      return { hasToken: !!t };
    },
    staleTime: Infinity,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      const res = await api<TokenResponse>("/api/auth/token", {
        method: "POST",
        body: input,
        noAuth: true,
      });
      await setToken(res.token);
      return res;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: sessionKey });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await clearToken();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: sessionKey });
      qc.clear();
    },
  });
}

export { ApiError };
