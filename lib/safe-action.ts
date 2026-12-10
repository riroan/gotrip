// 서버 액션 폼(새 여행·여행 편집·비밀번호·로그인)을 오프라인·끊긴 연결에서 눌러도 화면 전체가
// 오류 화면으로 바뀌고 입력이 날아가지 않게 — 폼 안 오류 문구로 돌려줌. redirect·notFound 는 그대로 통과.
const OFFLINE = "오프라인이라 저장 못 했어 — 인터넷이 연결되면 다시 눌러줘. 입력한 건 그대로 있어.";
const FAILED = "저장하지 못했어 — 연결을 확인하고 다시 눌러줘. 입력한 건 그대로 있어.";

export function isNextControlFlow(e: unknown): boolean {
  const digest = (e as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

/** 버튼형 서버 액션이 실패했을 때 보여 줄 문구 (오프라인이면 그렇다고) */
export function actionErrorMessage(): string {
  return typeof navigator !== "undefined" && navigator.onLine === false ? OFFLINE.replace("저장 못 했어", "못 했어") : FAILED.replace("저장하지 못했어", "하지 못했어");
}

export async function safeAction<S extends { error: string | null }>(prev: S, run: () => Promise<S>): Promise<S> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { ...prev, error: OFFLINE };
  try {
    return await run();
  } catch (e) {
    if (isNextControlFlow(e)) throw e;
    return { ...prev, error: typeof navigator !== "undefined" && navigator.onLine === false ? OFFLINE : FAILED };
  }
}
