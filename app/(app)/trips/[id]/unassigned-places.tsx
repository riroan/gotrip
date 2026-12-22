"use client";

// 어느 Day 에도 배치되지 않은 장소 — 예전에 기간을 줄여 Day 가 지워졌거나, 장소 추가 중
// 배치 저장이 실패한 경우 생김. 예전엔 이런 장소를 보여주는 화면이 없어 사실상 사라진 상태였음.
// 여기서 원하는 Day 끝으로 보내거나 삭제.
import { memo, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { formatDayMarker } from "@/lib/trip-helpers";
import { formatKm, nearestDay } from "@/lib/geo";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { isIndoor, isOutdoor, isSunny, isWet, type DayWeather } from "@/lib/weather";
import { bookingIsoToInput, reservedFor } from "@/lib/booking-time";
import { closedOn, museumMaybeClosed } from "@/lib/weekday-notes";
import { nearCity } from "@/lib/sakura";
import { holidayOn } from "@/lib/holidays";
import { cn } from "@/lib/utils";
import { WeatherIcon } from "@/components/weather-icon";

function UnassignedPlacesImpl({
  places,
  days,
  placeById,
  fromIdx = 0,
  onAssign,
  onDelete,
  onEdit,
  onSpread,
  weather,
  timezone,
  bookings,
  reach = () => true,
}: {
  /** 그날 묵는 곳에서 갈 만한 거리인지 — '맑은 날'·'비 오는 날' 추천이 다른 도시에 있는 날을 고르지 않게 */
  reach?: (p: TripDetail["places"][number], iso: string) => boolean;
  places: TripDetail["places"];
  days: TripDetail["days"];
  /** 메뉴 맨 위 '가까운 날' 추천용 (이미 잡힌 장소 좌표) */
  placeById?: Map<number, TripDetail["places"][number]>;
  /** 여행 중이면 오늘부터만 추천 */
  fromIdx?: number;
  onAssign: (placeId: number, dayId: number, startTime?: string | null) => void;
  onDelete: (placeId: number, label: string) => void;
  /** 이름을 눌러 메모(휴무·영업시간·예약 필요·현금만)·별명·링크 편집 — 날을 정하기 전에 적어 두기 */
  onEdit?: (placeId: number) => void;
  /** 빈 날에 한 번에 나눠 넣기 (없으면 버튼 숨김) */
  onSpread?: () => void;
  /** 날짜별 예보 — 메뉴에서 날 고를 때 날씨·이미 담긴 곳 수를 같이 */
  weather?: Record<string, DayWeather>;
  /** 같은 이름의 식당·체험 예약이 있으면 그 날을 맨 위에 추천 */
  bookings?: TripDetail["bookings"];
  /** 공휴일·연휴 표시 (lib/holidays) */
  timezone?: string;
}) {
  // 한 달 살기처럼 "가고 싶은 곳" 이 수십 개면 Day 들이 한참 아래로 밀림 → 처음엔 4곳만
  const [showAll, setShowAll] = useState(false);
  if (places.length === 0) return null;
  const COLLAPSED = 4;
  const shown = showAll || places.length <= COLLAPSED + 1 ? places : places.slice(0, COLLAPSED);
  // 여러 도시에 걸쳐 있으면 도시 이름을 한글로 — 주소가 "姫路市本町" 처럼 일본어라 어디인지 한눈에 안 보임
  const cityOf = (p: (typeof places)[number]) => (p.lat != null && p.lng != null ? nearCity({ lat: p.lat, lng: p.lng }) : null);
  const multiCity = new Set(places.map(cityOf).filter(Boolean)).size >= 2;
  return (
    <section
      aria-label="날짜 미정 장소"
      className="mb-5 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-line-2)] p-3"
    >
      <div className="px-1 pb-2 flex items-center justify-between gap-2">
        <h2 className="text-caption font-semibold text-[var(--color-text-3)]">날짜 미정 {places.length}</h2>
        {onSpread && (
          <button
            type="button"
            onClick={onSpread}
            className="pressable tap-target inline-flex items-center gap-1 text-caption font-semibold text-[var(--color-cyan)]"
          >
            <CalendarPlus aria-hidden className="w-3.5 h-3.5" />빈 날에 나눠 넣기
          </button>
        )}
      </div>
      <ul className="space-y-1.5">
        {shown.map((p) => {
          const label = placeLabel(p);
          const sub = placeSubLabel(p);
          return (
            <li
              key={p.id}
              className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-app)] border border-[var(--color-line)]"
            >
              <button
                type="button"
                onClick={() => onEdit?.(p.id)}
                disabled={!onEdit}
                aria-label={`${label} 메모 편집`}
                className="pressable flex-1 min-w-0 text-left"
              >
                <div className="text-body-s font-medium truncate">{label}</div>
                {(sub || p.notes || (multiCity && cityOf(p))) && (
                  <div className="text-micro text-[var(--color-text-3)] truncate">{[[multiCity && cityOf(p), sub].filter(Boolean).join(" · "), p.notes?.split("\n").join(" · ")].filter(Boolean).join(" — ")}</div>
                )}
              </button>
              <Menu>
                <MenuTrigger asChild>
                  <button
                    type="button"
                    className="pressable tap-target shrink-0 px-2.5 h-8 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-micro font-semibold"
                    aria-label={`${label} 배치`}
                  >
                    Day 로 보내기
                  </button>
                </MenuTrigger>
                <MenuContent>
                  {(() => {
                    const near = placeById ? nearestDay(p, days, placeById, fromIdx) : null;
                    // 공원·정원 같은 야외는 예보상 맑은 첫날도 (꽃구경 명소 담아 둔 것)
                    const sunnyIdx = isOutdoor(p) ? days.findIndex((d, i) => i >= fromIdx && isSunny(weather?.[d.date.slice(0, 10)]) && reach(p, d.date.slice(0, 10)) && !closedOn(p.notes, d.date.slice(0, 10))) : -1;
                    // 미술관·수족관 같은 실내는 비 예보 첫날 (비 오는 날 할 거리)
                    const wetIdx = isIndoor(p) ? days.findIndex((d, i) => i >= fromIdx && isWet(weather?.[d.date.slice(0, 10)]) && reach(p, d.date.slice(0, 10)) && !closedOn(p.notes, d.date.slice(0, 10))) : -1;
                    // 예약 탭에 이 장소의 식당·체험 예약이 있으면 그 날 (예약이 방문 날을 정함)
                    const booked = bookings?.find((b) => b.kind === "activity" && reservedFor([b], [p.name, p.alias]));
                    const bookedAt = booked ? bookingIsoToInput(booked.startAt, booked.localTime) : null;
                    const bookedIdx = bookedAt ? days.findIndex((d) => d.date.slice(0, 10) === bookedAt.slice(0, 10)) : -1;
                    if (!near && sunnyIdx < 0 && wetIdx < 0 && bookedIdx < 0) return null;
                    return (
                      <>
                        {bookedIdx >= 0 && (
                          <MenuItem onSelect={() => onAssign(p.id, days[bookedIdx].id, bookedAt!.slice(11, 16))}>
                            예약한 날 · Day {bookedIdx + 1} ({formatDayMarker(days[bookedIdx].date)} {bookedAt!.slice(11, 16)})
                          </MenuItem>
                        )}
                        {near && (
                          <MenuItem onSelect={() => onAssign(p.id, days[near.idx].id)}>
                            가까운 날 · Day {near.idx + 1} ({formatKm(near.km)})
                            {closedOn(p.notes, days[near.idx].date.slice(0, 10)) && " · 휴무"}
                          </MenuItem>
                        )}
                        {sunnyIdx >= 0 && (
                          <MenuItem onSelect={() => onAssign(p.id, days[sunnyIdx].id)}>
                            맑은 날 · Day {sunnyIdx + 1} ({formatDayMarker(days[sunnyIdx].date)})
                          </MenuItem>
                        )}
                        {wetIdx >= 0 && (
                          <MenuItem onSelect={() => onAssign(p.id, days[wetIdx].id)}>
                            비 오는 날 · Day {wetIdx + 1} ({formatDayMarker(days[wetIdx].date)})
                          </MenuItem>
                        )}
                        <MenuSeparator />
                      </>
                    );
                  })()}
                  {/* 여행 중이면 지난 날은 빼고 오늘부터 (한 달 여행에서 30줄 넘게 스크롤하던 것) */}
                  {days.map((d, i) =>
                    i < fromIdx ? null : (
                      <MenuItem key={d.id} onSelect={() => onAssign(p.id, d.id)}>
                        Day {i + 1} · {formatDayMarker(d.date)}
                        {weather?.[d.date.slice(0, 10)] && (
                          <WeatherIcon label={weather[d.date.slice(0, 10)].label} className="ml-1.5 w-3.5 h-3.5 text-[var(--color-text-3)]" />
                        )}
                        {d.items.length > 0 && (
                          <span className="ml-1.5 text-micro text-[var(--color-text-4)] tabular-nums">{d.items.length}곳</span>
                        )}
                        {/* 그날 묵는 곳에서 80km 넘게 떨어진 날 (후쿠오카에 있는 날에 교토 장소) */}
                        {!reach(p, d.date.slice(0, 10)) && (
                          <span className="ml-1.5 text-micro text-[var(--color-text-4)]">다른 도시</span>
                        )}
                        {closedOn(p.notes, d.date.slice(0, 10)) ? (
                          <span className="ml-1.5 text-micro font-semibold text-[var(--color-danger)]">휴무</span>
                        ) : (
                          timezone === "Asia/Tokyo" &&
                          museumMaybeClosed(p, d.date.slice(0, 10)) && (
                            <span className="ml-1.5 text-micro font-semibold text-[var(--color-amber)]">휴관일 듯</span>
                          )
                        )}
                        {(() => {
                          const h = timezone ? holidayOn(timezone, d.date.slice(0, 10)) : null;
                          if (!h) return null;
                          return (
                            <span className={cn("ml-1.5 text-micro", h.kind === "holiday" ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]")}>
                              {h.kind === "holiday" ? "공휴일" : h.name.split(" — ")[0]}
                            </span>
                          );
                        })()}
                        {i === fromIdx && fromIdx > 0 && (
                          <span className="ml-auto text-micro text-[var(--color-cyan)]">오늘</span>
                        )}
                      </MenuItem>
                    ),
                  )}
                  <MenuSeparator />
                  <MenuItem tone="danger" onSelect={() => onDelete(p.id, label)}>
                    장소 삭제
                  </MenuItem>
                </MenuContent>
              </Menu>
            </li>
          );
        })}
      </ul>
      {shown.length < places.length && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="pressable tap-target mt-2 w-full h-9 text-caption text-[var(--color-cyan)]"
        >
          {places.length - shown.length}곳 더 보기
        </button>
      )}
      {showAll && places.length > COLLAPSED + 1 && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="pressable tap-target mt-2 w-full h-9 text-caption text-[var(--color-text-3)]"
        >
          접기
        </button>
      )}
    </section>
  );
}

export const UnassignedPlaces = memo(UnassignedPlacesImpl);
