import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth-server";
import { fetchForecast, roundCoord, type DayWeather } from "@/lib/weather";

// GET /api/weather?lat=&lng=&start=YYYY-MM-DD&end=YYYY-MM-DD — Day 헤더용 일별 예보.
// 브라우저가 직접 외부 API 를 부르지 않도록 서버가 대신 (사용자 IP 비노출). 좌표는 도시 수준으로 반올림.
// 예보는 오늘~15일 뒤까지만 — 범위 밖이면 빈 결과.
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const cache = new Map<string, { at: number; data: Record<string, DayWeather> }>();
const TTL = 60 * 60 * 1000;

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function GET(req: Request) {
  try {
    await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const sp = new URL(req.url).searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  const start = sp.get("start") ?? "";
  const end = sp.get("end") ?? "";
  if (
    !Number.isFinite(lat) || !Number.isFinite(lng) ||
    Math.abs(lat) > 90 || Math.abs(lng) > 180 ||
    !ISO.test(start) || !ISO.test(end)
  ) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  // 예보 가능 범위로 자르기 (UTC 기준 ±1일 여유)
  const today = new Date().toISOString().slice(0, 10);
  const from = start < addDays(today, -1) ? addDays(today, -1) : start;
  const to = end > addDays(today, 15) ? addDays(today, 15) : end;
  if (from > to) return NextResponse.json({ days: {} });

  const key = `${roundCoord(lat)},${roundCoord(lng)},${from},${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json({ days: hit.data });
  try {
    const data = await fetchForecast(lat, lng, from, to);
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: Date.now(), data });
    return NextResponse.json({ days: data });
  } catch {
    // 외부 예보 실패 = "날씨 없음" — 502 로 주면 브라우저 콘솔에 매번 빨간 에러만 남음
    return NextResponse.json({ days: {} }, { headers: { "Cache-Control": "no-store" } });
  }
}
