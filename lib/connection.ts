// 진짜 연결됐는지. navigator.onLine 은 지하철·로밍처럼 '신호는 있는데 안 붙는' 곳에서 true 라 믿을 수 없음.
// 서버에 못 닿으면 오프라인으로 치고(저장은 대기열로 멈춤), 닿는지 가끔 두드려 보다가 닿으면 이어서 보냄.
import { onlineManager } from "@tanstack/react-query";

/** 요청이 서버에 닿지 않음 (끊김·배포 중) — 내용이 틀린 게 아니라서 그대로 다시 보내면 됨 */
export class UnreachableError extends TypeError {
  /** timedOut: 기다릴 만큼 기다림 — 한 번 더 해 볼 것 없이 바로 오프라인으로 */
  constructor(message: string, readonly timedOut = false) {
    super(message);
  }
}

/** 서버가 500 — DB 가 잠깐 죽었거나 진짜 버그. 어느 쪽인지 몰라 몇 번만 더 보내 봄 */
export class ServerError extends Error {}

const PROBE_MS = [3_000, 5_000, 10_000, 20_000, 30_000];
let timer: ReturnType<typeof setTimeout> | null = null;

/** 지금 서버에 닿는지 직접 두드려 봄 */
export async function reachable(ms = 8_000): Promise<boolean> {
  try {
    // HEAD — 서비스워커가 GET 은 저장해 둔 옛 응답으로 답함
    return navigator.onLine && (await fetch("/api/health", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout?.(ms) })).ok;
  } catch {
    return false;
  }
}

async function probe(step: number): Promise<void> {
  timer = null;
  if (onlineManager.isOnline()) return; // 'online' 이벤트가 먼저 옴
  if (await reachable()) onlineManager.setOnline(true);
  else schedule(step + 1);
}

function schedule(step: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void probe(step), PROBE_MS[Math.min(step, PROBE_MS.length - 1)]);
}

export function markUnreachable() {
  if (typeof window === "undefined" || !onlineManager.isOnline()) return;
  onlineManager.setOnline(false);
  schedule(0);
}

/** 앱을 켤 때 한 번 — TanStack Query 는 켜질 때 늘 연결됐다고 여겨서, 오프라인에서 다시 열면
 *  대기 중이던 저장을 보내려다 실패하고 버렸음. */
export function syncOnlineState() {
  if (typeof window !== "undefined" && !navigator.onLine) onlineManager.setOnline(false);
}

/** 앱으로 돌아왔을 때 — 다음 차례를 안 기다리고 바로 두드려 봄 */
export function probeNow() {
  if (onlineManager.isOnline()) return;
  if (timer) clearTimeout(timer);
  void probe(0);
}
