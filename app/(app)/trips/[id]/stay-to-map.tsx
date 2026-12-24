"use client";

// 숙소 예약 → 지도에 올리기. 예약엔 주소 글자만 있고 좌표가 없어서, 예약만 넣으면 지도의 집 핀·
// '숙소 주변' 검색·'숙소로 돌아가기'·도시 사이 점선이 전부 비어 있었음. 누르면 주소로 한 번 찾아
// (Places Text Search 1회 과금) 체크인 날 Plan 에 숙소 장소로 넣음.
import { useState } from "react";
import { MapPinPlus } from "lucide-react";
import { usePlacesAutocomplete } from "@/lib/hooks/use-places-autocomplete";
import { useCreatePlace } from "@/lib/hooks/trip-data/places";
import { bookingIsoToInput } from "@/lib/booking-time";
import { useToast } from "@/lib/toast";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

export function StayToMap({
  tripId,
  booking,
  places,
  days,
}: {
  tripId: number;
  booking: TripDetail["bookings"][number];
  places: TripDetail["places"];
  days: TripDetail["days"];
}) {
  const { ready, findByKeyword } = usePlacesAutocomplete();
  const create = useCreatePlace(tripId);
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  // 이미 올린 숙소 (아래에서 예약 제목 그대로 이름을 붙임)
  if (!ready || !booking.location || places.some((p) => p.category === "stay" && p.name === booking.title)) return null;

  async function add(e: React.MouseEvent) {
    e.stopPropagation(); // 카드 전체 탭(편집)으로 번지지 않게
    setBusy(true);
    try {
      // 주소 먼저 — 예약 제목은 "오사카 에어비앤비"처럼 내가 붙인 이름일 때가 많아 엉뚱한 곳이 잡힘
      const byAddress = await findByKeyword(booking.location!, {});
      if (!byAddress) {
        show({ variant: "error", title: "위치를 못 찾았어", description: "인터넷 연결을 확인하고 다시 눌러 줘" });
        return;
      }
      const hit = byAddress[0] ?? (await findByKeyword(`${booking.title} ${booking.location}`, {}))?.[0];
      if (!hit) {
        show({ variant: "error", title: "위치를 못 찾았어", description: "예약의 주소를 확인하거나 Plan 에서 직접 검색해 넣어줘" });
        return;
      }
      const checkIn = bookingIsoToInput(booking.startAt, booking.localTime).slice(0, 10);
      const dayIdx = days.findIndex((d) => d.date.slice(0, 10) === checkIn);
      create.mutate({
        dayId: days[dayIdx]?.id ?? null,
        name: booking.title,
        address: booking.location,
        lat: hit.lat,
        lng: hit.lng,
        category: "stay",
        link: null,
        notes: null,
        googlePlaceId: hit.placeId,
      });
      show({
        variant: "success",
        title: dayIdx >= 0 ? `지도에 올렸어 · Day ${dayIdx + 1}` : "지도에 올렸어 · 날짜 미정",
        description: `찾은 곳: ${hit.name}`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={add}
      disabled={busy}
      className="pressable tap-target self-start mt-1 px-2.5 h-8 inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-line)] text-caption text-[var(--color-text-2)] disabled:opacity-60"
    >
      <MapPinPlus aria-hidden className="w-4 h-4 mr-1 shrink-0" />
      {busy ? "찾는 중…" : "지도에 올리기"}
    </button>
  );
}
