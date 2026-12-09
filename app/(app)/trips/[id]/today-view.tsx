"use client";

// '여행 중' Today 탭. PWA 홈 아이콘으로 진입 → 5번째 탭 → 이 화면.
// - 미니지도 (현재 위치 핀 + 오늘 Day pins) sticky
// - PlanView(singleDayIdx={todayIdx}, now=...) 로 오늘 Day 1개만 렌더 + 시간 상태
// - todayIdx<0 → EmptyState (여행 전/후)
// 설계: ~/.gstack/projects/gotrip/riroan-main-design-20260426-202305.md
import { useSyncExternalStore } from "react";

function subscribeMinute(cb: () => void) {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
}
const minuteSnapshot = () => Math.floor(Date.now() / 60_000);
import { PlanView } from "./plan-view";
import { LazyMapView } from "./map-view-lazy";
import { Button, EmptyState } from "@/components/ui";
import { useGeolocation, type GeolocationStatus } from "@/lib/hooks/use-geolocation";
import { useUpdateDayItem, type TripDetail } from "@/lib/hooks/use-trip-data";
import { useDayWeather } from "@/lib/hooks/use-weather";
import { haptic } from "@/lib/haptic";
import { formatMoney, totalsByCurrency } from "@/lib/money";
import { bookingEventsOn, bookingIsoToInput, formatBookingTime } from "@/lib/booking-time";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { HotelIcon, PlaneIcon, TrainIcon } from "./booking-icons";
import { CopyCode, LocationLink } from "./copy-code";
import { ShowAddressButton } from "./show-address";
import { computeItemTimeState } from "./plan-view-helpers";
import { appleDirectionsUrl, canNavigate, googleDirectionsUrl } from "./directions-menu";
import { placeLabel } from "@/lib/place-label";
import { formatKm, haversineKm, walkMinutes } from "@/lib/geo";

type Props = {
  trip: TripDetail;
  todayIdx: number;
  selectedPlaceId: number | null;
  onSelectPlace: (id: number | null) => void;
  onFocusMap: (placeId: number) => void;
  onExpandFullMap: () => void;
  onGoPlan?: () => void;
  onGoExpense?: () => void;
  onGoChecklist?: () => void;
  onGoBooking?: () => void;
};

// 오늘이 trip 기간 밖일 때 표시할 메시지.
function describeOutOfRange(trip: TripDetail): { title: string; description: string } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(trip.startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(trip.endDate);
  end.setHours(0, 0, 0, 0);
  if (today < start) {
    const days = Math.round((start.getTime() - today.getTime()) / 86_400_000);
    return {
      title: `여행 시작까지 ${days}일`,
      description: "출발일이 되면 자동으로 오늘 일정이 펼쳐져.",
    };
  }
  if (today > end) {
    return {
      title: "여행 끝났어",
      description: "Plan 탭에서 다녀온 일정 다시 볼 수 있어.",
    };
  }
  // 일치 안 하는 케이스 (timezone 경계 등) — 일반 안내
  return {
    title: "오늘은 일정 없어",
    description: "Plan 탭에서 전체 일정 확인.",
  };
}

export function TodayView({
  trip,
  todayIdx,
  selectedPlaceId,
  onSelectPlace,
  onFocusMap,
  onExpandFullMap,
  onGoPlan,
  onGoExpense,
  onGoChecklist,
  onGoBooking,
}: Props) {
  // 매분 now 갱신 — past/now/upcoming 경계가 시간 흐름에 따라 바뀌도록.
  // 현재 시각 — 분 단위 갱신. 서버 렌더에선 null: 서버(UTC)와 폰(현지)의 "지금"·시간대가 달라
  // 지금/다음·지난 일정 표시가 hydration 불일치를 일으켰음 → 시간 의존 UI 는 클라이언트에서만.
  const minute = useSyncExternalStore(subscribeMinute, minuteSnapshot, () => null);
  const now = minute == null ? null : new Date(minute * 60_000);

  const geo = useGeolocation(true);
  const userLocation =
    geo.status === "ok" && geo.position
      ? { lat: geo.position.lat, lng: geo.position.lng }
      : null;

  if (todayIdx < 0) {
    const { title, description } = describeOutOfRange(trip);
    // 출발 전: "D-n" 만 보여주던 빈 화면 대신 지금 할 일(남은 준비물·첫 예약·첫날 일정)
    if (title.startsWith("여행 시작까지")) {
      return (
        <PreTrip
          trip={trip}
          title={title}
          onGoPlan={onGoPlan}
          onGoChecklist={onGoChecklist}
          onGoBooking={onGoBooking}
        />
      );
    }
    if (title === "여행 끝났어") {
      return <PostTrip trip={trip} onGoPlan={onGoPlan} onGoExpense={onGoExpense} />;
    }
    return (
      <EmptyState
        title={title}
        description={description}
        action={onGoPlan && <Button onClick={onGoPlan}>Plan 보기</Button>}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* 상단 sticky 미니지도. 데스크탑은 trip top tab(44) 바로 아래, 모바일은 글로벌 헤더 바로 아래.
          헤더 실 높이 = max(56px, env+44px) — env=0(데탑) 56, iPhone(env~59) 103. 이전 env+56 은
          노치 환경에서 12px sliver gap 이 보였음. md:top-11 override 는 그대로 동작 (CSS source order). */}
      <div
        className="sticky top-[max(56px,calc(env(safe-area-inset-top)+2.75rem))] md:top-11 z-[9] bg-[var(--color-app)]"
        // Dynamic Island 가 라이브 액티비티로 길어질 때 env top 점프 완화.
        style={{ transition: "top var(--duration-standard) var(--ease-out)" }}
      >
        {/* 작은 폰(SE 등)에선 지도가 화면을 덜 차지하게 — 화면 높이의 28%, 최대 220px */}
        <div className="overflow-hidden" style={{ height: "min(220px, 28dvh)" }}>
          <LazyMapView
            trip={trip}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={onSelectPlace}
            onBackToPlan={onSelectPlace}
            compact
            onExpandFull={onExpandFullMap}
            dayIdx={todayIdx}
            onDayIdxChange={() => {
              /* Today 탭에서는 day idx 고정 (오늘만) — chip 클릭 무시 */
            }}
            userLocation={userLocation}
          />
        </div>
        <div className="h-[1px] bg-[var(--color-line)]" />
      </div>

      {/* 오늘 Day 의 일정 — PlanView 재사용 (singleDayIdx 로 1개만, now 로 시각 상태) */}
      <div className="px-5 pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28">
        <LocationNotice status={geo.status} onRetry={geo.refresh} />
        {now && <NextUp trip={trip} todayIdx={todayIdx} now={now} userLocation={userLocation} />}
        <DayDone trip={trip} todayIdx={todayIdx} />
        <TodayBookings trip={trip} todayIdx={todayIdx} />
        <TodaySpend trip={trip} todayIdx={todayIdx} onGoExpense={onGoExpense} />
        <PlanView
          trip={trip}
          todayIdx={todayIdx}
          selectedPlaceId={selectedPlaceId}
          onFocusMap={onFocusMap}
          singleDayIdx={todayIdx}
          now={now}
          recordMode
        />
        <TomorrowPreview trip={trip} todayIdx={todayIdx} onGoPlan={onGoPlan} />
      </div>
    </div>
  );
}

// 오늘의 예약 이벤트 (TripIt 처럼 "오늘" 화면에 항공·숙소를 함께). Booking 탭에 따로 가지
// 않아도 출발·체크인 시각과 예약번호(탭하면 복사)가 바로 보이게.
function TodayBookings({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  const date = trip.days[todayIdx]?.date.slice(0, 10);
  if (!date) return null;
  const events = bookingEventsOn(trip.bookings, date);
  if (events.length === 0) return null;
  return (
    <ul className="mb-4 grid gap-2" aria-label="오늘의 예약">
      {events.map(({ booking, label, time }) => {
        const Icon =
          booking.kind === "flight" ? PlaneIcon : booking.kind === "stay" ? HotelIcon : TrainIcon;
        const color =
          booking.kind === "flight"
            ? "var(--color-cyan)"
            : booking.kind === "stay"
              ? "var(--color-violet)"
              : "var(--color-amber)";
        return (
          <li
            key={`${booking.id}-${label}`}
            className="flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]"
          >
            <span
              aria-hidden
              className="shrink-0 w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center"
              style={{ background: `color-mix(in oklab, ${color} 18%, transparent)`, color }}
            >
              <Icon className="w-4 h-4" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-mono font-semibold tabular-nums text-[var(--text-body-s)]">
                  {time}
                </span>
                <span className="text-[var(--text-micro)] font-semibold" style={{ color }}>
                  {label}
                </span>
                <span className="truncate text-[var(--text-body-s)]">{booking.title}</span>
              </div>
              {(booking.code || booking.location) && (
                <div className="flex items-center gap-2 mt-0.5 min-w-0 text-[var(--text-micro)] text-[var(--color-text-3)]">
                  {booking.code && <CopyCode code={booking.code} />}
                  {booking.location && <LocationLink location={booking.location} kind={booking.kind} />}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// 위치 권한 거부 복구 안내 (TODOS P3 eng-review T1). iOS Safari 는 한 번 거부하면 다시 묻지
// 않고 설정 앱 경로도 찾기 어려움 → 경로를 텍스트로 안내 (설정 앱 딥링크는 웹에서 불가).
// 신호 문제(unavailable)는 재시도 버튼만.
function LocationNotice({
  status,
  onRetry,
}: {
  status: GeolocationStatus;
  onRetry: () => void;
}) {
  if (status !== "denied" && status !== "unavailable") return null;
  const denied = status === "denied";
  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-amber)_40%,var(--color-line))] bg-[color-mix(in_oklab,var(--color-amber)_8%,var(--color-surface))]"
    >
      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-amber)]" aria-hidden>
        <path d="M12 21c-4 0-7-4-7-8a7 7 0 0 1 14 0c0 4-3 8-7 8Z" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="12" cy="11" r="2.5" stroke="currentColor" strokeWidth="1.75" />
      </svg>
      <div className="flex-1 min-w-0 text-[var(--text-caption)] leading-relaxed">
        {denied ? (
          <>
            <p className="font-semibold text-[var(--color-text)]">위치 권한이 꺼져 있어</p>
            {/* 설정 경로는 접어 둠 — 작은 화면에서 일정보다 안내가 더 크게 보이지 않게 */}
            <details className="mt-0.5 text-[var(--color-text-3)]">
              <summary className="cursor-pointer text-[var(--color-amber)]">켜는 방법</summary>
              <p className="mt-1">
                설정 앱 → 개인정보 보호 및 보안 → 위치 서비스 → Safari 웹 사이트 → &lsquo;앱을 사용하는
                동안&rsquo; 으로 바꾼 뒤 다시 시도해줘.
              </p>
            </details>
          </>
        ) : (
          <p className="text-[var(--color-text-2)]">현재 위치를 잡지 못했어 (실내·지하에서 자주 발생)</p>
        )}
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="pressable tap-target shrink-0 text-[var(--text-caption)] font-semibold text-[var(--color-amber)] px-1.5 h-7 rounded-[var(--radius-sm)] hover:bg-[var(--color-elevated)]"
      >
        다시 시도
      </button>
    </div>
  );
}

// 다음 일정 카드 (Citymapper·Google 지도 내비 카드처럼) — 오늘 일정 중 아직 안 끝났고
// 다녀왔어 표시도 안 한 첫 항목. 현재 위치를 알면 거리·도보 시간, 그리고 큰 길찾기 버튼.
function NextUp({
  trip,
  todayIdx,
  now,
  userLocation,
}: {
  trip: TripDetail;
  todayIdx: number;
  now: Date;
  userLocation: { lat: number; lng: number } | null;
}) {
  const updateItem = useUpdateDayItem(trip.id);
  const day = trip.days[todayIdx];
  if (!day) return null;
  let found: { item: (typeof day.items)[number]; state: "now" | "upcoming" } | null = null;
  for (const item of day.items) {
    if (item.visitedAt) continue;
    const state = computeItemTimeState(item.startTime, item.durationMin, day.date, now);
    if (state !== "past") {
      found = { item, state };
      break;
    }
  }
  if (!found) return null;
  const foundItem = found.item;
  const place = trip.places.find((p) => p.id === foundItem.placeId);
  if (!place) return null;
  const km = userLocation ? haversineKm(userLocation, place) : null;
  const walk = km != null ? walkMinutes(km) : null;
  const linkClass =
    "pressable flex-1 h-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-caption)] font-semibold";
  return (
    <section
      aria-label="다음 일정"
      className="mb-4 rounded-[var(--radius-lg)] border border-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_6%,var(--color-surface))] p-3.5"
    >
      <div className="flex items-baseline gap-2 text-[var(--text-micro)] font-mono font-bold tracking-wider text-[var(--color-cyan)]">
        {found.state === "now" ? "지금" : "다음"}
        {found.item.startTime && <span className="tabular-nums">{found.item.startTime}</span>}
      </div>
      <div className="mt-1 text-[var(--text-title)] font-bold truncate">{placeLabel(place)}</div>
      {km != null && (
        <div className="mt-0.5 text-[var(--text-caption)] text-[var(--color-text-3)] font-mono tabular-nums">
          여기서 {formatKm(km)}
          {walk != null && <> · 도보 약 {walk}분</>}
        </div>
      )}
      {/* 도착하면 여기서 바로 "다녀왔어" → 카드가 다음 일정으로 넘어감 */}
      <button
        type="button"
        onClick={() => {
          haptic();
          updateItem.mutate({ id: foundItem.id, visitedAt: new Date().toISOString() });
        }}
        className="pressable mt-3 w-full h-10 rounded-[var(--radius-md)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-[var(--text-caption)] font-semibold"
      >
        ✓ 다녀왔어 — 다음으로
      </button>
      {canNavigate(place) && (
        <div className="mt-2 flex gap-2">
          <a
            href={googleDirectionsUrl(place)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${linkClass} bg-[var(--color-cyan)] text-[var(--color-app)]`}
          >
            Google 지도 길찾기
          </a>
          <a
            href={appleDirectionsUrl(place)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${linkClass} bg-[var(--color-elevated)] border border-[var(--color-line)]`}
          >
            Apple 지도
          </a>
        </div>
      )}
      {/* 택시·길 물어볼 때 — 현지어 이름·주소를 화면 가득 */}
      <ShowAddressButton
        name={place.name}
        address={place.address}
        className="pressable mt-2 w-full h-10 rounded-[var(--radius-md)] border border-[var(--color-line)] text-[var(--text-caption)] font-semibold text-[var(--color-text-2)]"
      />
    </section>
  );
}

// 오늘 일정을 다 다녀왔으면 마무리 카드 — 몇 곳·평균 별점·이동 거리 (Polarsteps 식 하루 요약).
function DayDone({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  const day = trip.days[todayIdx];
  if (!day || day.items.length === 0 || day.items.some((it) => !it.visitedAt)) return null;
  const rated = day.items.filter((it) => it.rating != null);
  const avg = rated.length ? rated.reduce((s, it) => s + it.rating!, 0) / rated.length : null;
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  let km = 0;
  for (let i = 1; i < day.items.length; i++) {
    const a = placeById.get(day.items[i - 1].placeId);
    const b = placeById.get(day.items[i].placeId);
    km += (a && b && haversineKm(a, b)) || 0;
  }
  const best = rated.length
    ? rated.reduce((m, it) => (it.rating! > m.rating! ? it : m), rated[0])
    : null;
  const bestPlace = best ? placeById.get(best.placeId) : null;
  return (
    <section
      aria-label="오늘 일정 완료"
      className="mb-4 rounded-[var(--radius-lg)] border border-[color-mix(in_oklab,var(--color-ok)_45%,var(--color-line))] bg-[color-mix(in_oklab,var(--color-ok)_8%,var(--color-surface))] p-3.5"
    >
      <div className="text-[var(--text-title)] font-bold">오늘 일정 끝! 🎉</div>
      <div className="mt-1 text-[var(--text-caption)] text-[var(--color-text-2)] font-mono tabular-nums">
        {day.items.length}곳
        {avg != null && <> · 평균 ★{avg.toFixed(1)}</>}
        {km >= 0.05 && <> · {formatKm(km)}</>}
      </div>
      {bestPlace && best!.rating! >= 4 && (
        <div className="mt-1 text-[var(--text-caption)] text-[var(--color-text-3)] truncate">
          오늘의 최고: {placeLabel(bestPlace)} ★{best!.rating}
        </div>
      )}
    </section>
  );
}

// 내일 미리보기 — 저녁에 탭 전환 없이 내일 첫 일정·장소 수 확인.
function TomorrowPreview({
  trip,
  todayIdx,
  onGoPlan,
}: {
  trip: TripDetail;
  todayIdx: number;
  onGoPlan?: () => void;
}) {
  const day = trip.days[todayIdx + 1];
  // PlanView 와 같은 queryKey → 요청 중복 없음
  const weather = useDayWeather(
    trip.places,
    trip.days[0]?.date.slice(0, 10),
    trip.days[trip.days.length - 1]?.date.slice(0, 10),
  )[day?.date.slice(0, 10) ?? ""];
  if (!day || day.items.length === 0) return null;
  const wet = weather && /비|눈|뇌우|이슬비/.test(weather.label);
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const shown = day.items.slice(0, 3);
  return (
    <section aria-label="내일 일정" className="mt-6 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5">
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-[var(--text-caption)] font-semibold text-[var(--color-text-3)]">
          내일 · {day.items.length}곳
          {weather && (
            <span className="ml-1.5 font-normal tabular-nums" aria-label={`${weather.label} 최고 ${weather.max}도 최저 ${weather.min}도`}>
              <span aria-hidden>{weather.emoji}</span> {weather.max}°/{weather.min}°
            </span>
          )}
          {wet && <span className="ml-1.5 font-normal text-[var(--color-cyan)]">· 우산 챙겨</span>}
        </h2>
        {onGoPlan && (
          <button
            type="button"
            onClick={onGoPlan}
            className="pressable tap-target text-[var(--text-micro)] text-[var(--color-cyan)] px-1"
          >
            Plan 에서 보기
          </button>
        )}
      </div>
      <ol className="space-y-1">
        {shown.map((it) => {
          const p = placeById.get(it.placeId);
          if (!p) return null;
          return (
            <li key={it.id} className="flex items-baseline gap-2 text-[var(--text-body-s)] min-w-0">
              <span className="w-11 shrink-0 font-mono tabular-nums text-[var(--color-text-3)]">
                {it.startTime ?? "·"}
              </span>
              <span className="truncate">{placeLabel(p)}</span>
            </li>
          );
        })}
      </ol>
      {day.items.length > shown.length && (
        <div className="mt-1 text-[var(--text-micro)] text-[var(--color-text-4)]">
          외 {day.items.length - shown.length}곳
        </div>
      )}
    </section>
  );
}

// 오늘 지출 한 줄 — 통화별 합계 + 경비 탭으로 (기록도 거기서). 여행 중 "얼마 썼지?" 를 바로.
function TodaySpend({
  trip,
  todayIdx,
  onGoExpense,
}: {
  trip: TripDetail;
  todayIdx: number;
  onGoExpense?: () => void;
}) {
  const date = trip.days[todayIdx]?.date.slice(0, 10);
  if (!date || !onGoExpense) return null;
  const today = trip.expenses.filter((e) => e.spentOn.slice(0, 10) === date);
  const totals = totalsByCurrency(today);
  return (
    <button
      type="button"
      onClick={onGoExpense}
      className="pressable mb-4 w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] text-left"
    >
      <span aria-hidden>💳</span>
      <span className="flex-1 min-w-0 text-[var(--text-body-s)]">
        {totals.length ? (
          <>
            오늘 지출{" "}
            <b className="tabular-nums">{totals.map(([c, s]) => formatMoney(s, c)).join(" · ")}</b>
          </>
        ) : (
          <span className="text-[var(--color-text-3)]">오늘 쓴 돈 기록하기</span>
        )}
      </span>
      <span className="shrink-0 text-[var(--text-micro)] text-[var(--color-cyan)]">기록 →</span>
    </button>
  );
}

function PreTrip({
  trip,
  title,
  onGoPlan,
  onGoChecklist,
  onGoBooking,
}: {
  trip: TripDetail;
  title: string;
  onGoPlan?: () => void;
  onGoChecklist?: () => void;
  onGoBooking?: () => void;
}) {
  // describeOutOfRange 가 기기 날짜로 계산 → 서버/기기 날짜가 다를 수 있어 hydration 후에만 숫자 표시
  const hydrated = useHydrated();
  const left = trip.checklists.filter((c) => !c.done);
  const firstBooking = [...trip.bookings].sort((a, b) =>
    bookingIsoToInput(a.startAt, a.localTime).localeCompare(bookingIsoToInput(b.startAt, b.localTime)),
  )[0];
  const day1 = trip.days[0];
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const day1Weather = useDayWeather(
    trip.places,
    trip.days[0]?.date.slice(0, 10),
    trip.days[trip.days.length - 1]?.date.slice(0, 10),
  )[day1?.date.slice(0, 10) ?? ""];
  const card =
    "pressable w-full text-left rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4 flex flex-col gap-1";
  return (
    <div className="px-5 pt-6 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-3">
      <h2 className="text-2xl font-bold">{hydrated ? title : "출발 준비"}</h2>
      <p className="text-[var(--color-text-3)] text-sm -mt-1 mb-2">출발일이 되면 여기서 오늘 일정이 펼쳐져.</p>

      <button type="button" onClick={onGoChecklist} className={card}>
        <span className="text-xs font-semibold text-[var(--color-text-3)]">준비물</span>
        {trip.checklists.length === 0 ? (
          <span>아직 목록이 없어 — 여권부터 적어보자</span>
        ) : left.length === 0 ? (
          <span className="text-[var(--color-cyan)] font-semibold">다 챙겼어 ✓</span>
        ) : (
          <>
            <span className="font-semibold">{left.length}개 남음</span>
            <span className="text-sm text-[var(--color-text-2)] truncate">
              {left.slice(0, 4).map((c) => c.text).join(" · ")}
              {left.length > 4 && " …"}
            </span>
          </>
        )}
      </button>

      <button type="button" onClick={onGoBooking} className={card}>
        <span className="text-xs font-semibold text-[var(--color-text-3)]">첫 예약</span>
        {firstBooking ? (
          <span className="truncate">
            <span className="font-mono tabular-nums font-semibold mr-2">
              {formatBookingTime(firstBooking.startAt, firstBooking.localTime)}
            </span>
            {firstBooking.title}
          </span>
        ) : (
          <span>항공권·숙소를 넣어두면 출발 날 바로 보여</span>
        )}
      </button>

      {day1 && (
        <button type="button" onClick={onGoPlan} className={card}>
          <span className="text-xs font-semibold text-[var(--color-text-3)]">
            첫날 일정
            {day1Weather && (
              <span className="ml-1.5 font-normal tabular-nums">
                {day1Weather.emoji} {day1Weather.max}°/{day1Weather.min}°
              </span>
            )}
          </span>
          {day1.items.length === 0 ? (
            <span>아직 비어 있어 — Plan 에서 장소를 담아봐</span>
          ) : (
            <span className="text-sm text-[var(--color-text-2)] truncate">
              {day1.items
                .slice(0, 4)
                .map((it) => {
                  const p = placeById.get(it.placeId);
                  return p ? placeLabel(p) : null;
                })
                .filter(Boolean)
                .join(" → ")}
              {day1.items.length > 4 && " …"}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

// 여행이 끝난 뒤: 다녀온 곳·쓴 돈·별점 높은 곳 요약 (회고)
function PostTrip({
  trip,
  onGoPlan,
  onGoExpense,
}: {
  trip: TripDetail;
  onGoPlan?: () => void;
  onGoExpense?: () => void;
}) {
  const items = trip.days.flatMap((d) => d.items);
  const visited = items.filter((it) => it.visitedAt);
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const top = items
    .filter((it) => (it.rating ?? 0) >= 4)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 3);
  const totals = totalsByCurrency(trip.expenses);
  const card =
    "pressable w-full text-left rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4 flex flex-col gap-1";
  return (
    <div className="px-5 pt-6 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-3">
      <h2 className="text-2xl font-bold">여행 끝! 수고했어</h2>
      <p className="text-[var(--color-text-3)] text-sm -mt-1 mb-2">{trip.days.length}일 동안의 기록</p>

      <button type="button" onClick={onGoPlan} className={card}>
        <span className="text-xs font-semibold text-[var(--color-text-3)]">다녀온 곳</span>
        <span className="font-semibold">
          {visited.length > 0 ? `${visited.length}곳 / 계획 ${items.length}곳` : `계획한 곳 ${items.length}곳`}
        </span>
        {top.length > 0 && (
          <span className="text-sm text-[var(--color-text-2)] truncate">
            {top
              .map((it) => {
                const p = placeById.get(it.placeId);
                return p ? `${placeLabel(p)} ★${it.rating}` : null;
              })
              .filter(Boolean)
              .join(" · ")}
          </span>
        )}
      </button>

      <button type="button" onClick={onGoExpense} className={card}>
        <span className="text-xs font-semibold text-[var(--color-text-3)]">쓴 돈</span>
        {totals.length === 0 ? (
          <span>기록 없음</span>
        ) : (
          <span className="font-semibold tabular-nums">{totals.map(([c, v]) => formatMoney(v, c)).join(" · ")}</span>
        )}
      </button>
    </div>
  );
}
