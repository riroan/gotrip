import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { invertRates, type KrwRates } from "@/lib/fx";

// GET /api/fx?cur=JPY,USD — 통화 1단위당 원화 (ECB 기준, Frankfurter·키 없음). 6시간 캐시.
// ECB 에 없는 통화(TWD·VND 등)는 open.er-api 로 보충. 그래도 없는 통화는 결과에 없음 → 환산 표시 생략.
const CODE = /^[A-Z]{3}$/;
let cache: { at: number; rates: KrwRates } | null = null;
const TTL = 6 * 60 * 60 * 1000;
const ECB_URL = "https://api.frankfurter.app/latest?from=KRW";
const ER_URL = "https://open.er-api.com/v6/latest/KRW";

// { rates: { JPY: 0.107, … } } (base=KRW) 를 받아 숫자만 남김. 실패·형식 이상은 null.
async function fetchRates(url: string, key: "rates"): Promise<Record<string, number> | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, unknown>;
    const raw = json[key];
    if (!raw || typeof raw !== "object") return null;
    const out: Record<string, number> = {};
    for (const [c, v] of Object.entries(raw as Record<string, unknown>)) {
      if (CODE.test(c) && typeof v === "number" && Number.isFinite(v) && v > 0) out[c] = v;
    }
    return out;
  } catch {
    return null;
  }
}

export const GET = withUser(async (req) => {
  const want = (new URL(req.url).searchParams.get("cur") ?? "")
    .split(",")
    .filter((c) => CODE.test(c) && c !== "KRW")
    .slice(0, 10);
  if (!cache || Date.now() - cache.at > TTL) {
    // 1순위 Frankfurter(ECB) — 대만달러·베트남동 등은 없어 2순위(open.er-api, 키 없음)로 빈 통화만 채움.
    // 둘 다 실패하면 직전 캐시 유지, 그것도 없으면 빈 결과 (환산 표시 생략).
    const [ecb, er] = await Promise.all([fetchRates(ECB_URL, "rates"), fetchRates(ER_URL, "rates")]);
    if (ecb || er) cache = { at: Date.now(), rates: { ...invertRates(er ?? {}), ...invertRates(ecb ?? {}) } };
    else if (!cache) return NextResponse.json({ rates: {} }, { headers: { "Cache-Control": "no-store" } });
  }
  const rates: KrwRates = {};
  for (const c of want) if (cache.rates[c]) rates[c] = cache.rates[c];
  return NextResponse.json({ rates });
});
