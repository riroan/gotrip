"use client";

// 길찾기 — 장소를 Google 지도 / Apple 지도 앱으로 넘김.
// 앱 안 내비게이션은 스코프 밖(README "비핵심: 현장 내비게이션") 이라 외부 앱에 위임.
// https URL(universal link) 을 쓰면 앱이 설치돼 있으면 앱으로, 아니면 웹으로 열린다.
import { CarTaxiFront, Footprints, TrainFront } from "lucide-react";
import { useState } from "react";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui";
import { AddressScreen } from "./show-address";
import { cn } from "@/lib/utils";
import { placeLabel } from "@/lib/place-label";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

type Place = Pick<
  TripDetail["places"][number],
  "name" | "alias" | "address" | "lat" | "lng" | "googlePlaceId"
>;

function hasCoord(p: Place): p is Place & { lat: number; lng: number } {
  return p.lat != null && p.lng != null;
}

// 좌표 없을 때 검색어: 이름 + 주소 (이름만이면 동명 장소로 갈 수 있음).
function textQuery(p: Place) {
  return [p.name, p.address].filter(Boolean).join(" ");
}

// mode 없으면 Google 이 운전으로 잡는 일이 많음 — 일본·도시 여행은 전철·도보가 기본.
export type TravelMode = "transit" | "walking";

export function googleDirectionsUrl(p: Place, mode?: TravelMode) {
  // https://developers.google.com/maps/documentation/urls/get-started#directions-action
  const params = new URLSearchParams({ api: "1" });
  if (mode) params.set("travelmode", mode);
  params.set("destination", hasCoord(p) ? `${p.lat},${p.lng}` : textQuery(p));
  if (p.googlePlaceId) params.set("destination_place_id", p.googlePlaceId);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function appleDirectionsUrl(p: Place, mode?: TravelMode) {
  // daddr = 목적지. q 는 핀 라벨(장소 이름) 표시용. dirflg: r=대중교통, w=도보.
  const params = new URLSearchParams();
  params.set("daddr", hasCoord(p) ? `${p.lat},${p.lng}` : textQuery(p));
  if (mode) params.set("dirflg", mode === "transit" ? "r" : "w");
  params.set("q", placeLabel(p));
  return `https://maps.apple.com/?${params.toString()}`;
}

// 좌표·주소가 없어도(이름만으로 넣은 곳) 지도 앱이 이름으로 찾아 길을 잡아 줌 — 현지에 있으면 근처 결과 우선
export function canNavigate(p: Place) {
  return hasCoord(p) || !!p.address || !!p.name?.trim();
}

export function DirectionsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      {/* 화살표 표지판 (turn-right) */}
      <path
        d="M10.6 2.6a2 2 0 0 1 2.8 0l8 8a2 2 0 0 1 0 2.8l-8 8a2 2 0 0 1-2.8 0l-8-8a2 2 0 0 1 0-2.8z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M9 15v-2.5a1.5 1.5 0 0 1 1.5-1.5H15m-2-2 2 2-2 2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// trigger 는 아이콘 버튼(행 안) 또는 라벨 pill(지도 카드) 두 형태.
export function DirectionsMenu({
  place,
  variant = "icon",
  className,
}: {
  place: Place;
  variant?: "icon" | "pill";
  className?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [addrOpen, setAddrOpen] = useState(false);
  if (!canNavigate(place)) return null;
  return (
    <>
    <Menu open={menuOpen} onOpenChange={setMenuOpen}>
      <MenuTrigger asChild>
        <button
          type="button"
          // DayItemRow 안에서 쓰일 때: 행 본체 click(편집 시트)·SwipeRow 가로 swipe 와 분리.
          data-no-swipe
          onClick={(e) => e.stopPropagation()}
          aria-label={`${placeLabel(place)} 길찾기`}
          className={cn(
            "pressable tap-target shrink-0 inline-flex items-center justify-center transition",
            variant === "icon"
              ? "w-8 h-8 rounded-[var(--radius-sm)] text-[var(--color-cyan)] hover:bg-[var(--color-elevated)]"
              : "h-10 gap-1.5 px-3 rounded-full bg-[var(--color-cyan)] text-[var(--color-app)] text-body-s font-semibold",
            className,
          )}
        >
          <DirectionsIcon className="w-4 h-4" />
          {variant === "pill" && <span>길찾기</span>}
        </button>
      </MenuTrigger>
      <MenuContent>
        {/* Portal 로 렌더되지만 React 이벤트는 React 트리 따라 버블 → 부모 행의
            onClick(편집 시트 열기)·SwipeRow pointer 핸들러로 새지 않게 차단. */}
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <MenuItem href={googleDirectionsUrl(place, "transit")}><TrainFront aria-hidden className="w-4 h-4 mr-2 shrink-0" />Google 지도 · 대중교통</MenuItem>
          <MenuItem href={googleDirectionsUrl(place, "walking")}><Footprints aria-hidden className="w-4 h-4 mr-2 shrink-0" />Google 지도 · 걷기</MenuItem>
          <MenuItem href={appleDirectionsUrl(place, "transit")}><TrainFront aria-hidden className="w-4 h-4 mr-2 shrink-0" />Apple 지도 · 대중교통</MenuItem>
          {/* 택시 기사에게 보여줄 큰 글씨 화면 */}
          <MenuItem
            onSelect={() => {
              setMenuOpen(false);
              setAddrOpen(true);
            }}
          >
            <CarTaxiFront aria-hidden className="w-4 h-4 mr-2 shrink-0" />주소 크게 보기
          </MenuItem>
        </div>
      </MenuContent>
    </Menu>
    <AddressScreen open={addrOpen} onOpenChange={setAddrOpen} name={place.name} address={place.address} />
    </>
  );
}
