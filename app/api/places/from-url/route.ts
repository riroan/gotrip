import { NextResponse } from "next/server";
import { z } from "zod";
import { withUser, parseBody, errorResponse } from "@/lib/api";
import { rateLimitHit, rateLimitStatus } from "@/lib/rate-limit";
import { isAllowedMapsUrl, parseMapsUrl } from "@/lib/maps-url";

// POST /api/places/from-url { url } — 구글 지도 공유 링크(단축 링크 포함)에서 장소 이름·좌표 추출.
// 리다이렉트는 수동으로 따라가며 매 단계 구글 지도 호스트인지 확인 (SSRF 방지), 최대 5번·단계당 5초.
const bodySchema = z.object({ url: z.string().max(2000) });

// 서버가 대신 외부(구글 지도)로 요청을 보내는 길이라 사용자당 10분에 60번까지
const LIMIT = 60;
const WINDOW_MS = 10 * 60 * 1000;

export const POST = withUser(async (req, userId) => {
  const rlKey = `from-url:${userId}`;
  if (rateLimitStatus(rlKey, LIMIT).limited) return errorResponse(429, "too_many_requests");
  rateLimitHit(rlKey, WINDOW_MS);
  const { url } = await parseBody(req, bodySchema);

  // 공유 문구에 섞여 오는 경우("… https://maps.app.goo.gl/xx") 첫 URL 만
  const first = /https?:\/\/\S+/.exec(url)?.[0];
  if (!first || !isAllowedMapsUrl(first)) {
    return errorResponse(400, "unsupported_url");
  }

  // 이름만 있고 좌표가 없으면(앱 공유 링크) 한 번 더 따라가 보고, 그래도 없으면 이름만이라도
  let named: ReturnType<typeof parseMapsUrl> = null;
  const answer = (p: NonNullable<typeof named>) => NextResponse.json({ ...p, name: p.name?.slice(0, 200) ?? null, url: linkOf(p) });
  // 컴퓨터에서 복사한 긴 주소는 링크 칸(500자)을 넘어 저장이 안 됐음 — 이름·좌표로 짧은 링크를 만들어 줌
  const linkOf = (p: NonNullable<typeof named>) =>
    first.length <= 500
      ? first
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : (p.name ?? "").slice(0, 40))}`;
  let current = first;
  for (let hop = 0; hop < 5; hop++) {
    const direct = parseMapsUrl(current);
    if (direct?.lat != null && direct.lng != null) return answer({ ...named, ...direct });
    if (direct && named) break;
    named ??= direct;
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; gotrip)" },
      });
    } catch {
      if (named) break;
      return errorResponse(502, "fetch_failed");
    }
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      const next = new URL(loc, current).toString();
      if (!isAllowedMapsUrl(next)) {
        if (named) break;
        return errorResponse(400, "unsupported_url");
      }
      current = next;
      continue;
    }
    break;
  }
  if (named) return answer(named);
  return errorResponse(422, "no_place");
});
