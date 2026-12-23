// 메모리 기반 고정 윈도우 rate limiter.
// replicas: 1 (k8s/deployment.yaml) 단일 인스턴스 전제 — 여러 pod 로 늘리면 Redis 등 공유 저장소 필요.
// pod 재시작 시 초기화되지만 무차별 대입을 늦추는 목적엔 충분.

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function sweep(now: number) {
  // 오래된 키 정리 — 맵이 무한히 커지지 않게 (가끔만).
  if (buckets.size < 1000) return;
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

export function rateLimitStatus(key: string, limit: number, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) return { limited: false, retryAfterMs: 0 };
  return { limited: b.count >= limit, retryAfterMs: b.resetAt - now };
}

export function rateLimitHit(key: string, windowMs: number, now = Date.now()) {
  sweep(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    b.count += 1;
  }
}

/**
 * 한 번 쓰기 — 남아 있으면 바로 세고 통과. 비밀번호·코드 확인처럼 중간에 await 가 있는 일은 확인 "전에"
 * 불러야 함: 틀린 뒤에 세면 동시에 보낸 요청들이 모두 "아직 0번" 으로 보고 제한을 지나감.
 */
export function rateLimitTake(key: string, limit: number, windowMs: number, now = Date.now()) {
  const status = rateLimitStatus(key, limit, now);
  if (!status.limited) rateLimitHit(key, windowMs, now);
  return status;
}

/** 맞았으면 방금 센 한 번을 돌려줌 */
export function rateLimitRefund(key: string) {
  const b = buckets.get(key);
  if (b && b.count > 0) b.count -= 1;
}

export function rateLimitReset(key: string) {
  buckets.delete(key);
}
