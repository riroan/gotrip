// 새 버전을 올리면 켜 둔 앱의 옛 조각 파일이 서버에서 사라짐 — 아직 안 열어 본 탭을 누르면 오류 화면이 뜨고
// '다시 시도' 로도 안 풀렸음(실패한 조각은 다시 안 받음). 화면을 통째로 새로 열어야 함.
export function isMissingChunk(error: { name?: string; message?: string }): boolean {
  return error.name === "ChunkLoadError" || /failed to load chunk|loading (?:css )?chunk|dynamically imported module|importing a module script/i.test(error.message ?? "");
}

const KEY = "gotrip:reloaded-at";
/** 1분 안에 이미 새로 열었는데 또 그러면 false (되풀이되지 않게) */
export function reloadOnce(now = Date.now()): boolean {
  try {
    if (now - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch {
    return false; // 기억을 못 하면 끝없이 새로 열 수 있음
  }
  window.location.reload();
  return true;
}
