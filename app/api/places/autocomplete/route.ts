import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth-server";

// Google Places Autocomplete 프록시. 모바일 / 외부 클라이언트 용.
// 키는 서버에만 유지 (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY 또는 GOOGLE_MAPS_API_KEY).
// session token 은 클라이언트가 생성해 details 호출까지 유지 → 한 세션 = 1 빌링.
//
// 응답 형태: { ready, predictions: [{ placeId, mainText, secondaryText, description }] }
export async function GET(req: Request) {
  try {
    await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const sessionToken = url.searchParams.get("token") ?? "";
  const language = url.searchParams.get("language") ?? "ko";
  // country 제한은 명시 시에만 적용. 여행 앱이라 기본은 글로벌.
  const region = url.searchParams.get("region") ?? "";

  const key =
    process.env.GOOGLE_MAPS_API_KEY ??
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "GOOGLE_MAPS_API_KEY 미설정" },
      { status: 503 },
    );
  }

  if (!q.trim()) {
    return NextResponse.json({ predictions: [] });
  }

  const params = new URLSearchParams({
    input: q,
    key,
    language,
    sessiontoken: sessionToken,
  });
  if (region) {
    params.set("components", `country:${region}`);
  }
  const upstream = `https://maps.googleapis.com/maps/api/place/autocomplete/json?${params}`;
  const r = await fetch(upstream);
  if (!r.ok) {
    return NextResponse.json(
      { error: `upstream ${r.status}` },
      { status: 502 },
    );
  }
  const data = await r.json();
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    return NextResponse.json(
      { error: data.error_message ?? data.status },
      { status: 502 },
    );
  }

  const predictions = (data.predictions ?? []).map(
    (p: {
      place_id: string;
      description: string;
      structured_formatting?: { main_text?: string; secondary_text?: string };
    }) => ({
      placeId: p.place_id,
      description: p.description,
      mainText: p.structured_formatting?.main_text ?? p.description,
      secondaryText: p.structured_formatting?.secondary_text ?? "",
    }),
  );

  return NextResponse.json({ predictions });
}
