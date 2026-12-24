// 하루 동선 정리 — 좌표 기반 직선거리 합이 짧아지도록 순서 재배열 (API 비용 0).
// - 첫 장소는 고정 (보통 숙소·출발지).
// - 가까운 곳부터(nearest neighbor) 잡고 2-opt 로 교차 경로를 풀어 다듬음. 하루 일정은
//   많아야 10~20곳이라 O(n³) 2-opt 도 충분히 빠름.
// - 좌표 없는 항목은 원래 순서대로 맨 뒤.
import { haversineKm } from "./geo";

type Pt = { lat: number | null; lng: number | null };

function dist(a: Pt, b: Pt) {
  return haversineKm(a, b) ?? 0;
}

export function routeLengthKm<T>(items: T[], pos: (t: T) => Pt): number {
  let sum = 0;
  for (let i = 1; i < items.length; i++) {
    const km = haversineKm(pos(items[i - 1]), pos(items[i]));
    if (km != null) sum += km;
  }
  return sum;
}

export function optimizeRoute<T>(items: T[], pos: (t: T) => Pt): T[] {
  if (items.length < 3) return items;
  const hasCoord = (t: T) => pos(t).lat != null && pos(t).lng != null;
  const [first, ...rest] = items;
  if (!hasCoord(first)) return items;
  const withCoord = rest.filter(hasCoord);
  const without = rest.filter((t) => !hasCoord(t));

  // nearest neighbor
  const route: T[] = [first];
  const left = [...withCoord];
  while (left.length > 0) {
    const cur = pos(route[route.length - 1]);
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      if (dist(cur, pos(left[i])) < dist(cur, pos(left[best]))) best = i;
    }
    route.push(left.splice(best, 1)[0]);
  }

  // 원래 순서에서 다듬은 것도 견줘 봄 — 가까운 곳부터 잡으면 가끔 원래보다 길어짐. 줄지 않으면 그대로 둠
  const was = routeLengthKm([first, ...withCoord], pos);
  const [best] = [untangle(route, pos), untangle([first, ...withCoord], pos)].sort((a, b) => routeLengthKm(a, pos) - routeLengthKm(b, pos));
  return routeLengthKm(best, pos) < was - 1e-6 ? [...best, ...without] : items;
}

// 2-opt (열린 경로, 첫 점 고정): 구간 [i..j] 를 뒤집어 짧아지면 채택
function untangle<T>(start: T[], pos: (t: T) => Pt): T[] {
  const route = [...start];
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const a = pos(route[i - 1]);
        const b = pos(route[i]);
        const c = pos(route[j]);
        const d = j + 1 < route.length ? pos(route[j + 1]) : null;
        const before = dist(a, b) + (d ? dist(c, d) : 0);
        const after = dist(a, c) + (d ? dist(b, d) : 0);
        if (after + 1e-9 < before) {
          route.splice(i, j - i + 1, ...route.slice(i, j + 1).reverse());
          improved = true;
        }
      }
    }
  }
  return route;
}
