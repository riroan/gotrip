"use client";

// Today 탭: 오늘이 여행 기간 밖일 때 — 출발 전(할 일 카드)·여행 후(회고)·그 외 안내.
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { BookingDialog } from "./sheets";
import { AirportAccess } from "./airport-access";
import { useState } from "react";
import { formatDayMarker } from "@/lib/trip-helpers";
import { useShareText } from "@/lib/hooks/use-share-text";
import { cn } from "@/lib/utils";
import { StayCompareCard } from "./stay-compare";
import { nextSteps, paidSteps, prepTimeline, stepDate, type PrepStatus, type PrepStep } from "@/lib/pretrip-timeline";
import { useCreateChecklist, useUpdateChecklist } from "@/lib/hooks/trip-data/checklist";
import { haptic } from "@/lib/haptic";
import { FestivalCard } from "./festival-card";
import { sumoStep } from "@/lib/festivals";
import { LocalGuideCard } from "./local-guide";
import { Footprint } from "./footprint";
import { CancelDue, ReservationDue } from "./today-cards";
import { CalendarPlus, CalendarX2, Check, ChevronDown, ChevronRight, Share } from "lucide-react";
import { WeatherIcon } from "@/components/weather-icon";
import { Button, EmptyState } from "@/components/ui";
import { type TripDetail } from "@/lib/hooks/use-trip-data";
import { useTripWeather } from "@/lib/hooks/use-weather";
import { formatMoney, totalsByCurrency } from "@/lib/money";
import { bookingEventsOn, bookingIsoToInput, formatBookingTime } from "@/lib/booking-time";
import { totalInKrw } from "@/lib/fx";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { placeLabel } from "@/lib/place-label";
import { shutOn } from "@/lib/year-end";
import { nearCity, sakuraTrip } from "@/lib/sakura";
import { moveOn, stayHomeOn } from "@/lib/day-hops";
import { nozomiReserved } from "@/lib/shinkansen";
import { stayGaps } from "@/lib/stay-gaps";
import { holidaysIn } from "@/lib/holidays";
import { airportBy, isDomesticRoute } from "@/lib/airports";
import { nearestWithin, weatherRegions } from "@/lib/weather-regions";
import { useCreatePlace } from "@/lib/hooks/trip-data/places";
import { useToast } from "@/lib/toast";
import { NewYearCard } from "./new-year-card";
import { localDateIn } from "@/lib/hooks/use-trip-local-date";
import { SeasonLines } from "@/components/season-lines";
import { garbageCity } from "@/lib/garbage";
import { climateCityIn, climateCityOf, climateFor } from "@/lib/climate";
import { seasonTipsFor } from "@/lib/season-tips";

// 탭하면 해당 탭으로 가는 요약 카드
const card =
  "pressable w-full text-left rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4 flex flex-col gap-1";

type Range = { kind: "before"; days: number } | { kind: "after" } | { kind: "unknown" };

// 기기 날짜 기준 여행 기간 밖의 어디인지.
export function outOfRange(trip: TripDetail, now = new Date()): Range {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = new Date(trip.startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(trip.endDate);
  end.setHours(0, 0, 0, 0);
  if (today < start) return { kind: "before", days: Math.round((start.getTime() - today.getTime()) / 86_400_000) };
  if (today > end) return { kind: "after" };
  return { kind: "unknown" }; // 시간대 경계 등
}

export function OutOfRangeView({
  trip,
  onGoPlan,
  onGoChecklist,
  onGoBooking,
  onGoExpense,
}: {
  trip: TripDetail;
  onGoPlan?: () => void;
  onGoChecklist?: () => void;
  onGoBooking?: () => void;
  onGoExpense?: () => void;
}) {
  const range = outOfRange(trip);
  if (range.kind === "before") {
    // 출발 전: "D-n" 만 보여주던 빈 화면 대신 지금 할 일(남은 준비물·첫 예약·첫날 일정)
    return (
      <PreTrip
        trip={trip}
        daysUntil={range.days}
        title={range.days === 1 ? "내일 출발!" : `여행 시작까지 ${range.days}일`}
        onGoPlan={onGoPlan}
        onGoChecklist={onGoChecklist}
        onGoBooking={onGoBooking}
      />
    );
  }
  if (range.kind === "after") return <PostTrip trip={trip} onGoPlan={onGoPlan} onGoExpense={onGoExpense} />;
  return (
    <EmptyState
      aboveTabBar
        icon={<CalendarX2 aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
      title="오늘은 일정 없어"
      description="전체 일정은 일정 탭에 있어."
      action={onGoPlan && <Button onClick={onGoPlan}>전체 일정 보기</Button>}
    />
  );
}

function PreTrip({
  trip,
  title,
  daysUntil,
  onGoPlan,
  onGoChecklist,
  onGoBooking,
}: {
  trip: TripDetail;
  title: string;
  daysUntil: number;
  onGoPlan?: () => void;
  onGoChecklist?: () => void;
  onGoBooking?: () => void;
}) {
  // describeOutOfRange 가 기기 날짜로 계산 → 서버/기기 날짜가 다를 수 있어 hydration 후에만 숫자 표시
  const hydrated = useHydrated();
  // '살 것'(현지 쇼핑 메모)은 빼고 짐 준비물만 — 살 것 하나만 있어도 '다 챙겼어'로 보이던 것
  const packing = trip.checklists.filter((c) => c.category !== "buy");
  const left = packing.filter((c) => !c.done);
  const firstBooking = [...trip.bookings].sort((a, b) =>
    bookingIsoToInput(a.startAt, a.localTime).localeCompare(bookingIsoToInput(b.startAt, b.localTime)),
  )[0];
  const now = useNowMinute();
  const day1 = trip.days[0];
  const undated = trip.places.filter((p) => !trip.days.some((d) => d.items.some((it) => it.placeId === p.id))).length;
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const day1Weather = useTripWeather(trip)[day1?.date.slice(0, 10) ?? ""];
  const soon = daysUntil <= 14;
  const day1Empty = !!day1 && day1.items.length === 0 && !day1.title;
  const todo = [
    !firstBooking && { label: "예약", hint: "항공권·숙소를 넣으면 출발 날 바로 보여", go: onGoBooking },
    day1Empty && { label: "첫날", hint: "도착한 날 갈 곳 담기", go: onGoPlan },
    packing.length === 0 && { label: "준비물", hint: "여권부터 적어보자", go: onGoChecklist },
  ].filter((t) => typeof t === "object");
  const packingCard = packing.length > 0 && (
      <button type="button" onClick={onGoChecklist} className={card}>
        <span className="text-caption font-semibold text-[var(--color-text-3)]">준비물</span>
        {left.length === 0 ? (
          <span className="text-[var(--color-cyan)] font-semibold">다 챙겼어 <Check aria-hidden className="inline w-4 h-4 align-[-0.15em]" /></span>
        ) : (
          <>
            <span className="font-semibold">{left.length}개 남음</span>
            <span className="text-body-s text-[var(--color-text-2)] truncate">
              {left.slice(0, 4).map((c) => c.text).join(" · ")}
              {left.length > 4 && " …"}
            </span>
          </>
        )}
      </button>
  );
  // 한 달 살기 계획은 몇 달에 걸쳐 조금씩 — 얼마나 채웠는지 한눈에
  const planCard = trip.days.length >= 14 && (
        <button type="button" onClick={onGoPlan} className={card}>
          <span className="text-caption font-semibold text-[var(--color-text-3)]">계획 현황</span>
          <span className="font-semibold tabular-nums">
            장소 있는 날 {trip.days.filter((d) => d.items.length > 0).length}/{trip.days.length}일
            {trip.days.some((d) => d.title && d.items.length === 0) && ` · 이름만 ${trip.days.filter((d) => d.title && d.items.length === 0).length}일`}
          </span>
          <span className="text-body-s text-[var(--color-text-2)] tabular-nums">
            {undated > 0 && `가고 싶은 곳(날짜 미정) ${undated}곳 · `}
            <span className="whitespace-nowrap">{trip.budgetAmount && trip.budgetCurrency ? `예산 ${formatMoney(trip.budgetAmount, trip.budgetCurrency)}` : "예산 아직"}</span>
          </span>
          {/* 도시별 박 수 — 여러 도시를 도는 여행의 뼈대 */}
          {(() => {
            const runs: [string, number][] = [];
            for (const d of trip.days.slice(0, -1)) {
              const h = stayHomeOn(trip, d.date.slice(0, 10));
              const c = h ? nearCity({ lat: h.lat!, lng: h.lng! }) : null;
              if (!c) continue;
              if (runs.at(-1)?.[0] === c) runs.at(-1)![1]++;
              else runs.push([c, 1]);
            }
            return runs.length >= 2 ? (
              <span className="text-body-s text-[var(--color-text-2)] tabular-nums">{runs.map(([c, n]) => `${c} ${n}박`).join(" → ")}</span>
            ) : null;
          })()}
        </button>
      );
  return (
    <div className="px-5 pt-6 pb-[calc(120px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-3 md:max-w-3xl md:mx-auto md:w-full">
      <h2 className="text-display font-bold">{hydrated ? title : "출발 준비"}</h2>
      <p className="text-[var(--color-text-3)] text-body-s -mt-1 mb-2">출발일이 되면 여기서 오늘 일정이 펼쳐져.</p>

      {/* 몇 달 전에 여는 이유는 '지금 뭐 해야 하지' — 맨 위. 숫자가 기기 날짜라 붙기 전엔 자리만 */}
      {hydrated ? <PrepTimeline trip={trip} daysUntil={daysUntil} /> : <div aria-hidden className="h-[236px] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)]" />}
      <CancelDue trip={trip} withinDays={14} onGoBooking={onGoBooking} className="" />
      {hydrated && <NewYearCard trip={trip} today={localDateIn(trip.timezone)} />}
      {now && <ReservationDue trip={trip} todayIdx={-1} now={now} className="" />}
      {/* 숙소를 정하기 전 — 몇 달 전엔 이게 제일 큰 일 */}
      {!trip.bookings.some((b) => b.kind === "stay") && <StayCompareCard trip={trip} />}
      {/* 멀면 계획부터, 2주 안이면 짐·첫날부터 */}
      {soon && packingCard}
      {!soon && planCard}
      {firstBooking && (
        <button type="button" onClick={onGoBooking} className={card}>
          <span className="text-caption font-semibold text-[var(--color-text-3)]">첫 예약</span>
          <span className="truncate">
            <span className="font-mono tabular-nums font-semibold mr-2">
              {formatBookingTime(firstBooking.startAt, firstBooking.localTime)}
            </span>
            {firstBooking.title}
          </span>
          {firstBooking.kind === "flight" && firstBooking.localTime && daysUntil <= 3 && (() => {
            // 전날 밤 알람을 맞출 때 제일 궁금한 것
            const by = airportBy(bookingIsoToInput(firstBooking.startAt, true).slice(11, 16), isDomesticRoute(`${firstBooking.title} ${firstBooking.location ?? ""}`));
            return by && <span className="text-caption font-semibold text-[var(--color-amber)]">공항 {by.prevDay ? `전날 밤 ${by.time}` : by.time}까지</span>;
          })()}
        </button>
      )}
      {(firstBooking || soon) && <AirportAccess trip={trip} />}
      {day1 && !day1Empty && (
        <button type="button" onClick={onGoPlan} className={card}>
          <span className="text-caption font-semibold text-[var(--color-text-3)]">
            첫날 일정
            {day1Weather && (
              <span className="ml-1.5 font-normal tabular-nums">
                <WeatherIcon label={day1Weather.label} /> {day1Weather.max}°/{day1Weather.min}°
              </span>
            )}
          </span>
          {day1.items.length === 0 ? (
            <span className="text-body-s text-[var(--color-text-2)]">{day1.title}</span>
          ) : (
            <span className="text-body-s text-[var(--color-text-2)] truncate">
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
      {soon ? planCard : packingCard}
      {/* 아직 빈 것들은 한 카드에 한 줄씩 — 빈 카드 셋이 화면 절반을 차지했음 */}
      {todo.length > 0 && (
        <section aria-label="아직 비어 있는 것" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] py-1">
          {todo.map((t) => (
            <button key={t.label} type="button" onClick={t.go} className="pressable w-full min-h-11 px-4 py-2 flex items-center gap-3 text-left">
              <span className="shrink-0 w-14 text-caption font-semibold text-[var(--color-text-3)]">{t.label}</span>
              <span className="flex-1 min-w-0 text-body-s text-[var(--color-text-2)]">{t.hint}</span>
              <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-4)]" />
            </button>
          ))}
        </section>
      )}
      <SeasonCard trip={trip} />
      {trip.days.length >= 7 && <SpecialDays trip={trip} />}
      <FestivalCard trip={trip} />
      {trip.timezone === "Asia/Tokyo" && <SakuraSpots trip={trip} />}
      <LocalGuideCard timezone={trip.timezone} city={climateCityOf(trip)} notes={trip.notes} trash={garbageCity(trip)} months={[...new Set(trip.days.map((d) => Number(d.date.slice(5, 7))))]} />
    </div>
  );
}

// 여행 중 공휴일·연휴 — 가게 휴무·붐빔·미술관 휴관을 몇 달 전 계획 때 미리 (춘분 3/21·대체휴일 3/22·봄방학)
function SpecialDays({ trip }: { trip: TripDetail }) {
  const [booking, setBooking] = useState<{ title: string; date: string; flight?: boolean } | { gap: { from: string; to: string } } | null>(null);
  const [all, setAll] = useState(false);
  // 숙소 예약이 없는 밤 — 예약 탭까지 안 가도 보이게 (숙소를 하나라도 넣은 여행에서만)
  const gaps = stayGaps(trip.startDate, trip.endDate, trip.bookings).map((g) => ({
    from: g.from,
    to: g.to,
    kind: "gap" as const,
    name: `숙소 예약 없는 밤${g.nights > 1 ? ` (${g.nights}박)` : ""}`,
    gap: { from: g.from, to: g.to },
  }));
  // 다른 지역(80km+)으로 옮기는 날 — 교통편 예약이 없으면 같이 (신칸센 지정석은 미리)
  const moves = trip.days
    .map((d) => d.date.slice(0, 10))
    .flatMap((iso) => {
      const label = moveOn(trip, iso);
      if (!label) return [];
      const booked = bookingEventsOn(trip.bookings, iso).some((e) => e.booking.kind === "transport" || e.booking.kind === "flight");
      return [{ from: iso, to: iso, kind: "move" as const, name: `${label}${booked ? "" : ` — 교통편 예약 없음${trip.timezone === "Asia/Tokyo" && nozomiReserved(iso) ? " (노조미 자유석 없는 날)" : ""}`}`, book: booked ? undefined : label }];
    });
  // 메모의 휴무 요일에 걸린 일정 — 출발 전에 다른 날로 옮기기
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const shut = trip.days.flatMap((d) => {
    const iso = d.date.slice(0, 10);
    return d.items
      .map((it) => placeById.get(it.placeId))
      .filter((p) => p && shutOn(p, iso))
      .map((p) => ({ from: iso, to: iso, kind: "closed" as const, name: `${placeLabel(p!)} 휴무일 — 다른 날로 옮기기` }));
  });
  // 식당·체험 예약 — 날짜가 박힌 일정이라 그 주변 계획의 기준
  const booked = trip.bookings
    .filter((b) => b.kind === "activity")
    .map((b) => {
      const at = bookingIsoToInput(b.startAt, b.localTime);
      return { from: at.slice(0, 10), to: at.slice(0, 10), kind: "move" as const, name: `${b.title} ${at.slice(11, 16)} 예약` };
    });
  // 가는 편만 넣고 귀국편은 안 넣은 경우 — 마지막 날 공항 갈 시각 안내가 안 나옴
  const last = trip.endDate.slice(0, 10);
  const out = trip.bookings.find((b) => b.kind === "flight");
  const back =
    out && !bookingEventsOn(trip.bookings, last).some((e) => e.booking.kind === "flight")
      ? [{ from: last, to: last, kind: "move" as const, name: "귀국 — 항공편 예약 없음", book: "귀국편", flight: true }]
      : [];
  // 귀국편은 날짜순에 넣으면 '더 보기' 뒤로 숨어서 맨 위에
  const list = [...back, ...[...holidaysIn(trip.timezone, trip.days.map((d) => d.date.slice(0, 10))), ...moves, ...shut, ...booked, ...gaps].sort((a, b) => a.from.localeCompare(b.from))];
  if (list.length === 0) return null;
  return (
    <section className={card}>
      <span className="text-caption font-semibold text-[var(--color-text-3)]">여행 중 알아 둘 날</span>
      <ul className="space-y-1.5">
        {(all ? list : list.slice(0, 8)).map((h) => (
          <li key={`${h.kind}${h.from}${h.name}`} className="flex items-start gap-2 text-body-s">
            <span className="shrink-0 font-mono tabular-nums text-[var(--color-text-3)]">
              {formatDayMarker(h.from)}
              {h.to !== h.from && `–${formatDayMarker(h.to).split(" ")[0]}`}
            </span>
            <span
              className={cn(
                "min-w-0",
                h.kind === "holiday" || h.kind === "closed" ? "text-[var(--color-danger)]" : h.kind === "move" || h.kind === "gap" ? "text-[var(--color-cyan)]" : "text-[var(--color-amber)]",
              )}
            >
              {/* 교통편이 없는 이동일은 눌러서 그날 날짜·교통으로 채운 예약 창 */}
              {"book" in h && typeof h.book === "string" ? (
                <button type="button" onClick={() => setBooking({ title: String(h.book), date: h.from, flight: "flight" in h })} className="pressable py-2 -my-2 text-left underline decoration-dotted underline-offset-2">
                  {h.name}
                </button>
              ) : "gap" in h ? (
                <button type="button" onClick={() => setBooking({ gap: h.gap })} className="pressable py-2 -my-2 text-left underline decoration-dotted underline-offset-2">
                  {h.name}
                </button>
              ) : (
                h.name
              )}
            </span>
          </li>
        ))}
      </ul>
      {/* 예전엔 8줄에서 말없이 잘려 뒤쪽 식당 예약·이동일이 안 보였음 */}
      {!all && list.length > 8 && (
        <button type="button" onClick={() => setAll(true)} className="pressable tap-target self-start text-micro text-[var(--color-cyan)]">
          {list.length - 8}개 더 보기
        </button>
      )}
      {booking && (
        <BookingDialog
          tripId={trip.id}
          open
          onOpenChange={(v) => !v && setBooking(null)}
          mode={"gap" in booking ? { kind: "create", gap: booking.gap } : { kind: "create", preset: { kind: booking.flight ? "flight" : "transport", title: booking.title, date: booking.date, time: "10:00" } }}
        />
      )}
    </section>
  );
}

// 출발 전 준비 타임라인 — 지금 할 차례(D-n 이 지난 것)를 강조, 체크리스트에서 끝낸 건 완료
function PrepTimeline({ trip, daysUntil }: { trip: TripDetail; daysUntil: number }) {
  const steps = prepTimeline(
    trip.timezone,
    trip.days.length,
    daysUntil,
    [...trip.checklists, ...paidSteps(trip.expenses, trip.startDate)],
    trip.bookings.map((b) => b.kind),
    [...new Set(trip.days.map((d) => Number(d.date.slice(5, 7))))],
    sumoStep(trip.places, trip.startDate, trip.endDate),
  );
  // 접어 두면 다음 할 일 3개만 — 지난 것(지금)부터
  const todo = nextSteps(steps, daysUntil);
  const [all, setAll] = useState(false);
  const shown = all ? steps : todo.slice(0, 3);
  const create = useCreateChecklist(trip.id);
  const update = useUpdateChecklist(trip.id);
  // 줄을 눌러 완료/취소 — 같은 키워드의 체크리스트 항목을 체크하거나, 없으면 완료된 항목으로 새로 남김
  function toggle(step: PrepStep, status: PrepStatus) {
    const match = (c: { text: string; category?: string | null }) =>
      c.category !== "buy" && step.keywords.some((k) => c.text.toLowerCase().includes(k.toLowerCase()));
    haptic();
    if (status === "done") {
      for (const c of trip.checklists) if (c.done && match(c)) update.mutate({ id: c.id, done: false });
      return;
    }
    const open = trip.checklists.find((c) => !c.done && match(c));
    if (open) update.mutate({ id: open.id, done: true });
    else create.mutate({ text: step.text, done: true });
  }
  return (
    <section aria-label="출발 준비 타임라인" className="rounded-[var(--radius-lg)] border border-[color-mix(in_oklab,var(--color-cyan)_35%,var(--color-line))] bg-[var(--color-surface)] px-4 pt-3.5 pb-1">
      <h3 className="flex items-baseline justify-between text-caption font-semibold text-[var(--color-text-3)] mb-1.5">
        <span>
          다음 할 일
          <span className="ml-1.5 font-normal tabular-nums">
            {steps.length - todo.length}/{steps.length}
          </span>
        </span>
        {/* 앱을 안 열어도 그날 아침 알려 주게 — 앞으로 할 것만 (지난 건 '지금') */}
        {steps.some((s) => s.status === "later") && (
          <a href={`/api/trips/${trip.id}/calendar?prep=1`} className="pressable tap-target inline-flex items-center gap-1 font-semibold text-[var(--color-cyan)]">
            <CalendarPlus aria-hidden className="w-3.5 h-3.5" />
            캘린더에 넣기
          </a>
        )}
      </h3>
      <ol className="flex flex-col">
        {todo.length === 0 && !all && (
          <li className="py-1.5 text-body-s font-semibold text-[var(--color-cyan)]">
            준비 다 끝났어 <Check aria-hidden className="inline w-4 h-4 align-[-0.15em]" />
          </li>
        )}
        {shown.map(({ step, status }) => (
          <li key={step.text}>
          <button
            type="button"
            onClick={() => toggle(step, status)}
            // 예약 탭에 항공·숙소가 있어 완료된 줄은 예약을 지워야 풀리므로 누를 게 없음
            disabled={status === "done" && !!step.byBooking && !trip.checklists.some((c) => c.done && step.keywords.some((k) => c.text.toLowerCase().includes(k.toLowerCase())))}
            aria-pressed={status === "done"}
            className="pressable w-full text-left flex items-start gap-2.5 py-1.5 disabled:cursor-default"
          >
            <span className={cn("shrink-0 w-12 pt-0.5 text-micro tabular-nums whitespace-nowrap", status === "now" ? "font-semibold text-[var(--color-cyan)]" : "text-[var(--color-text-3)]")}>
              <span className="sr-only">출발 {step.before}일 전, </span>
              {status === "now" ? "지금" : formatDayMarker(`${stepDate(trip.startDate, step)}T00:00:00Z`)}
            </span>
            {status === "done" ? (
              <Check aria-hidden className="shrink-0 mt-0.5 w-4 h-4 text-[var(--color-ok)]" />
            ) : (
              <span
                aria-hidden
                className={cn(
                  "shrink-0 mt-1.5 w-2 h-2 rounded-full",
                  status === "now" ? "bg-[var(--color-cyan)]" : "bg-[var(--color-line-2)]",
                )}
              />
            )}
            <span
              className={cn(
                "flex-1 min-w-0 text-body-s",
                status === "done" && "line-through text-[var(--color-text-4)]",
                status === "now" && "text-[var(--color-text)] font-semibold",
                status === "later" && "text-[var(--color-text-2)]",
              )}
            >
              {step.text}
              <span className="sr-only">{status === "done" ? " (완료)" : status === "now" ? " (지금 할 차례)" : ""}</span>
            </span>
          </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        aria-expanded={all}
        onClick={() => setAll((v) => !v)}
        className="pressable w-full min-h-11 -mb-1 flex items-center justify-center gap-1 text-caption text-[var(--color-text-2)]"
      >
        {all ? "접기" : "출발까지 전체 보기"}
        <ChevronDown aria-hidden className={cn("w-4 h-4 transition-transform", all && "rotate-180")} />
      </button>
      {all && <p className="mb-1 text-micro text-[var(--color-text-3)]">줄을 눌러 완료 — 체크리스트에도 남아. 캘린더에 넣으면 그날 아침 9시에 알려 줘.</p>}
    </section>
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
  const shareText = useShareText();
  const items = trip.days.flatMap((d) => d.items);
  const visited = items.filter((it) => it.visitedAt);
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const top = items
    .filter((it) => (it.rating ?? 0) >= 4)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 3);
  const totals = totalsByCurrency(trip.expenses);
  // 한 달 살기 회고 — 두 번 이상 다녀온 '단골' 과 숙소 뺀 하루 생활비
  const visits = new Map<number, number>();
  for (const it of visited) visits.set(it.placeId, (visits.get(it.placeId) ?? 0) + 1);
  const regulars = [...visits]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .flatMap(([id, n]) => {
      const p = placeById.get(id);
      return p ? [`${placeLabel(p)} ${n}번`] : [];
    });
  const main = totals[0]?.[0];
  const rates = useKrwRates(totals.map(([c]) => c));
  const krw = rates && totals.some(([c]) => c !== "KRW") ? totalInKrw(totals, rates) : null;
  // 출발 전에 낸 항공권·입장권은 하루 평균에서 뺌 (경비 탭과 같게)
  const living = main
    ? trip.expenses.filter((e) => e.currency === main && e.category !== "stay" && e.spentOn.slice(0, 10) >= trip.startDate.slice(0, 10)).reduce((a, e) => a + e.amount, 0)
    : 0;
  return (
    <div className="px-5 pt-6 pb-[calc(120px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-3 md:max-w-3xl md:mx-auto md:w-full">
      <h2 className="text-display font-bold">여행 끝! 수고했어</h2>
      <p className="text-[var(--color-text-3)] text-body-s -mt-1 mb-2">{trip.days.length}일 동안의 기록</p>

      <button type="button" onClick={onGoPlan} className={card}>
        <span className="text-caption font-semibold text-[var(--color-text-3)]">다녀온 곳</span>
        <span className="font-semibold">
          {visited.length > 0 ? `${visited.length}곳 / 계획 ${items.length}곳` : `계획한 곳 ${items.length}곳`}
        </span>
        {top.length > 0 && (
          <span className="text-body-s text-[var(--color-text-2)] truncate">
            {top
              .map((it) => {
                const p = placeById.get(it.placeId);
                return p ? `${placeLabel(p)} ★${it.rating}` : null;
              })
              .filter(Boolean)
              .join(" · ")}
          </span>
        )}
        {regulars.length > 0 && (
          <span className="text-body-s text-[var(--color-text-2)] truncate">단골 · {regulars.join(" · ")}</span>
        )}
      </button>

      <button type="button" onClick={onGoExpense} className={card}>
        <span className="text-caption font-semibold text-[var(--color-text-3)]">쓴 돈</span>
        {totals.length === 0 ? (
          <span>기록 없음</span>
        ) : (
          <span className="font-semibold tabular-nums">{totals.map(([c, v]) => formatMoney(v, c)).join(" · ")}</span>
        )}
        {krw != null && (
          <span className="text-body-s text-[var(--color-text-2)] tabular-nums">{totals.length > 1 ? "합쳐서 " : ""}약 {formatMoney(krw, "KRW")}</span>
        )}
        {main && trip.days.length >= 7 && living > 0 && (
          <span className="text-body-s text-[var(--color-text-2)] tabular-nums">
            하루 평균 {formatMoney(Math.round(living / trip.days.length), main)} (숙소 빼고)
          </span>
        )}
      </button>

      <Footprint trip={trip} />

      {/* 같이 간 사람·가족에게 한 번에 — 기간·다녀온 곳·별점 높은 곳·단골·쓴 돈 */}
      <button
        type="button"
        onClick={() => {
          const lines = [
            `${trip.title} (${formatDayMarker(trip.startDate)} – ${formatDayMarker(trip.endDate)}, ${trip.days.length}일)`,
            visited.length > 0 ? `다녀온 곳 ${visited.length}곳` : `계획한 곳 ${items.length}곳`,
            ...(top.length
              ? [
                  `좋았던 곳: ${top
                    .map((it) => {
                      const p = placeById.get(it.placeId);
                      return p ? `${placeLabel(p)} ★${it.rating}` : null;
                    })
                    .filter(Boolean)
                    .join(", ")}`,
                ]
              : []),
            ...(regulars.length ? [`단골: ${regulars.join(", ")}`] : []),
            ...(totals.length ? [`쓴 돈: ${totals.map(([c, v]) => formatMoney(v, c)).join(" + ")}`] : []),
          ];
          void shareText({ title: `${trip.title} 여행 요약`, text: lines.join("\n"), copied: "여행 요약을 복사했어" });
        }}
        className="pressable mt-1 h-11 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-body-s font-semibold"
      >
        <Share aria-hidden className="w-4 h-4" />
        여행 요약 공유
      </button>
    </div>
  );
}

// 여행이 평년 벚꽃 시기와 겹치면 — 그 도시 대표 꽃구경 명소를 탭 한 번에 '날짜 미정' 으로 담기
// (준비 타임라인의 '꽃구경 명소 정리'). 담은 곳은 Plan 에서 날을 정하면 됨.
function SakuraSpots({ trip }: { trip: TripDetail }) {
  const create = useCreatePlace(trip.id);
  const { show } = useToast();
  const regions = weatherRegions(trip);
  const sakura = sakuraTrip(
    trip.days.map((d) => d.date.slice(0, 10)),
    (iso) => regions.find((r) => r.dates.includes(iso)) ?? null,
  );
  if (!sakura) return null;
  const names = new Set(trip.places.map((p) => p.name));
  const pinned = trip.places.flatMap((p) => (p.lat != null && p.lng != null ? [{ lat: p.lat, lng: p.lng }] : []));
  // 이름이 달라도(구글 검색으로 넣은 "오사카 성") 500m 안에 이미 있으면 담은 것 — 같은 곳을 두 번 담지 않게
  const have = (name: string, lat: number, lng: number) => names.has(name) || !!nearestWithin({ lat, lng }, pinned, 0.5);
  return (
    <section aria-label="벚꽃 명소" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4">
      <div className="text-caption font-semibold text-[var(--color-text-3)]">{sakura.city} 꽃구경 명소 — 날짜 미정으로 담아 두기</div>
      <div className="text-micro text-[var(--color-text-4)] tabular-nums">평년 개화 {sakura.bloom} · 만개 {sakura.full} — 해마다 1~2주 차이</div>
      <ul className="mt-1.5">
        {sakura.spots.map(([name, ja, lat, lng]) => (
          <li key={name} className="flex items-center gap-2 py-1 border-t border-[var(--color-line)] first:border-t-0">
            <span className="flex-1 min-w-0 text-body-s truncate">
              {name} <span className="text-micro text-[var(--color-text-4)]">{ja}</span>
            </span>
            {have(name, lat, lng) ? (
              <span className="shrink-0 inline-flex items-center gap-1 px-2 text-micro text-[var(--color-text-3)]">
                <Check aria-hidden className="w-3.5 h-3.5" />
                담음
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  create.mutate({ name, address: ja, lat, lng, category: "sight" });
                  haptic();
                  show({ variant: "success", title: `${name} — 날짜 미정에 담았어` });
                }}
                aria-label={`${name} 날짜 미정에 담기`}
                className="pressable tap-target shrink-0 px-2 text-caption font-semibold text-[var(--color-cyan)]"
              >
                + 담기
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// 이 시기엔 — 달마다 보통 기온·옷차림과 그 달에 알아 둘 것. 짐 싸기 전에 가장 먼저 궁금한 것.
function SeasonCard({ trip }: { trip: TripDetail }) {
  const months = [...new Set(trip.days.map((d) => Number(d.date.slice(5, 7))))];
  const tips = months.flatMap((m) => {
    const city = climateCityIn(trip, m);
    return seasonTipsFor(trip.timezone, [m], city).map((t) => ({ ...t, city }));
  });
  if (tips.length === 0) return null;
  // 달마다 있는 도시가 다르면 줄마다 도시 이름을
  const city = tips.every((t) => t.city === tips[0].city) ? tips[0].city : null;
  return (
    <section aria-label="이 시기엔" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4">
      <h3 className="text-caption font-semibold text-[var(--color-text-3)]">
        이 시기엔{city && <span className="font-normal"> · 기온은 {city} 평년</span>}
      </h3>
      <ul className="mt-2 flex flex-col gap-3">
        {tips.map((t) => {
          const c = climateFor(t.city, t.month);
          return (
            <li key={t.month}>
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold tabular-nums">{t.month}월</span>
                {c && (
                  <span className="text-body-s tabular-nums">
                    {!city && `${t.city} `}낮 {c.max}° · 아침 {c.min}° <span className="text-[var(--color-text-2)]">— {c.wear}</span>
                  </span>
                )}
              </p>
              {t.text.includes("\n") ? (
                // 줄이 여럿인 달은 제목만 — 몇 달 전엔 훑고, 짐 쌀 때 펼쳐 봄
                <details className="group text-caption text-[var(--color-text-2)] leading-relaxed">
                  <summary className="pressable tap-target cursor-pointer list-none [&::-webkit-details-marker]:hidden mt-0.5 flex items-center gap-1">
                    <span className="min-w-0 truncate">{t.text.split("\n").map((l) => l.split(":")[0]).join(" · ")}</span>
                    <ChevronDown aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-180" />
                  </summary>
                  <SeasonLines text={t.text} />
                </details>
              ) : (
                <p className="mt-0.5 text-caption text-[var(--color-text-2)] leading-relaxed">{t.text}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
