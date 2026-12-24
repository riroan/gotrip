// 첫 화면에 필요 없는 조각(다른 탭·시트)을 화면이 뜬 뒤 쉬는 틈에 하나씩 미리 받음.
// 한꺼번에 받으면 그동안 손가락에 반응을 못 하고, 안 받아 두면 데이터가 끊긴 곳에서 시트가 안 열림
// (한 번 받은 조각은 서비스워커가 저장해 둠).
type Load = () => Promise<unknown>;

const queue: Load[] = [];
const seen = new Set<Load>();
let running = false;

function idle(run: () => void) {
  // Safari 는 requestIdleCallback 이 없음
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 2000 });
  else window.setTimeout(run, 120);
}

function next() {
  const load = queue.shift();
  if (!load) {
    running = false;
    return;
  }
  load()
    .catch(() => seen.delete(load)) // 끊긴 채로 켰을 때 — 다음에 다시
    .finally(() => idle(next));
}

export function idleLoad(...loads: Load[]) {
  for (const load of loads) {
    if (seen.has(load)) continue;
    seen.add(load);
    queue.push(load);
  }
  if (running || !queue.length) return;
  running = true;
  window.setTimeout(() => idle(next), 1200);
}
