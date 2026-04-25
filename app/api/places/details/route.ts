import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth-server";

// Google Places Details 프록시. Basic tier 필드만 — 요금 tier 상승 방지.
//
// 응답: { placeId, name, address, lat, lng, types }
export async function GET(req: Request) {
  try {
    await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const url = new URL(req.url);
  const placeId = url.searchParams.get("placeId") ?? "";
  const sessionToken = url.searchParams.get("token") ?? "";
  const language = url.searchParams.get("language") ?? "ko";

  const key =
    process.env.GOOGLE_MAPS_API_KEY ??
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "GOOGLE_MAPS_API_KEY 미설정" },
      { status: 503 },
    );
  }
  if (!placeId) {
    return NextResponse.json({ error: "placeId 필요" }, { status: 400 });
  }

  const params = new URLSearchParams({
    place_id: placeId,
    key,
    language,
    fields: "place_id,name,formatted_address,geometry,types",
    sessiontoken: sessionToken,
  });
  const upstream = `https://maps.googleapis.com/maps/api/place/details/json?${params}`;
  const r = await fetch(upstream);
  if (!r.ok) {
    return NextResponse.json(
      { error: `upstream ${r.status}` },
      { status: 502 },
    );
  }
  const data = await r.json();
  if (data.status !== "OK" || !data.result) {
    return NextResponse.json(
      { error: data.error_message ?? data.status },
      { status: 502 },
    );
  }
  const p = data.result;
  return NextResponse.json({
    placeId: p.place_id ?? placeId,
    name: p.name ?? "",
    address: p.formatted_address ?? null,
    lat: p.geometry?.location?.lat ?? null,
    lng: p.geometry?.location?.lng ?? null,
    types: p.types ?? null,
  });
}
