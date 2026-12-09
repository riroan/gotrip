import { NextResponse } from "next/server";
import { z } from "zod";
import { withUser, parseBody, errorResponse } from "@/lib/api";
import { isAllowedMapsUrl, parseMapsUrl } from "@/lib/maps-url";

// POST /api/places/from-url { url } — 구글 지도 공유 링크(단축 링크 포함)에서 장소 이름·좌표 추출.
// 리다이렉트는 수동으로 따라가며 매 단계 구글 지도 호스트인지 확인 (SSRF 방지), 최대 5번·단계당 5초.
const bodySchema = z.object({ url: z.string().max(2000) });

export const POST = withUser(async (req) => {
  const { url } = await parseBody(req, bodySchema);

  // 공유 문구에 섞여 오는 경우("… https://maps.app.goo.gl/xx") 첫 URL 만
  const first = /https?:\/\/\S+/.exec(url)?.[0];
  if (!first || !isAllowedMapsUrl(first)) {
    return errorResponse(400, "unsupported_url");
  }

  let current = first;
  for (let hop = 0; hop < 5; hop++) {
    const direct = parseMapsUrl(current);
    if (direct) return NextResponse.json({ ...direct, url: first });
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; gotrip)" },
      });
    } catch {
      return errorResponse(502, "fetch_failed");
    }
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      const next = new URL(loc, current).toString();
      if (!isAllowedMapsUrl(next)) return errorResponse(400, "unsupported_url");
      current = next;
      continue;
    }
    break;
  }
  return errorResponse(422, "no_place");
});
