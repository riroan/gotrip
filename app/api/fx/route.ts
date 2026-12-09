import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth-server";
import { invertRates, type KrwRates } from "@/lib/fx";

// GET /api/fx?cur=JPY,USD — 통화 1단위당 원화 (ECB 기준, Frankfurter·키 없음). 6시간 캐시.
// 지원 안 하는 통화(VND·TWD 등)는 결과에 없음 → 클라이언트는 환산 표시를 생략.
const CODE = /^[A-Z]{3}$/;
let cache: { at: number; rates: KrwRates } | null = null;
const TTL = 6 * 60 * 60 * 1000;

export async function GET(req: Request) {
  try {
    await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const want = (new URL(req.url).searchParams.get("cur") ?? "")
    .split(",")
    .filter((c) => CODE.test(c) && c !== "KRW")
    .slice(0, 10);
  if (!cache || Date.now() - cache.at > TTL) {
    try {
      // 전체 통화를 한 번에 받아 캐시 (요청마다 통화 조합이 달라도 외부 호출은 6시간에 1번)
      const res = await fetch("https://api.frankfurter.app/latest?from=KRW", {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { rates?: Record<string, number>; date?: string };
      cache = { at: Date.now(), rates: invertRates(json.rates ?? {}) };
    } catch {
      // 환율 못 받음 = 환산 표시 생략 (502 대신 빈 결과)
      if (!cache) return NextResponse.json({ rates: {} }, { headers: { "Cache-Control": "no-store" } });
    }
  }
  const rates: KrwRates = {};
  for (const c of want) if (cache.rates[c]) rates[c] = cache.rates[c];
  return NextResponse.json({ rates });
}
