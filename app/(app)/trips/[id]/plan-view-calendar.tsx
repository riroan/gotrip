"use client";

// 한 달 달력 — 2주+ 여행의 Plan 맨 위. 30개 Day 박스를 스크롤로 뒤지지 않고 날짜를 눌러 바로 이동.
// 장소가 있는 날은 점, 공휴일은 빨강·연휴 시즌은 주황 숫자, 오늘은 테두리. 요일 칸에 맞춰 첫 주 앞은 비움.
import { holidayOn } from "@/lib/holidays";
import { sakuraOn } from "@/lib/sakura";
import { shortTitle } from "@/lib/day-title";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { formatDayMarker } from "@/lib/trip-helpers";
import { isWet, type DayWeather } from "@/lib/weather";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

const WD = ["일", "월", "화", "수", "목", "금", "토"];

export function MonthCalendar({
  days,
  timezone,
  todayIdx,
  onJump,
  sakuraNear,
  weather,
  closedDay,
  cities,
  noStay,
  outCities,
  areaNames,
}: {
  /** 묵는 도시 밖으로 나가는 날의 그 도시 (당일치기) */
  outCities?: (string | null)[];
  /** 이름 없는 날에 담긴 곳들의 동네 ("시부야") */
  areaNames?: (string | null)[];
  /** 숙소 예약이 없는 밤 — 칸 아래 '숙소 ?' */
  noStay?: boolean[];
  /** 날마다 묵는 도시 (여러 도시를 도는 여행만) — 도시가 바뀌는 첫날 칸에 이름: "언제부터 오사카지?" */
  cities?: (string | null)[] | null;
  days: TripDetail["days"];
  timezone: string;
  todayIdx: number;
  onJump: (idx: number) => void;
  /** 일본 봄 여행: 평년 벚꽃 만개 무렵을 분홍 배경으로 — 그날 있는 곳(지역) 기준 가까운 대도시 */
  sakuraNear?: (iso: string) => { lat: number; lng: number } | null;
  /** 예보(오늘~2주) — 비·눈 오는 날은 파란 점 (꽃구경·야외 날 고르기) */
  weather?: Record<string, DayWeather>;
  /** 메모의 휴무 요일에 걸린 장소가 낀 날 — 빨간 점 (한 달 일정에서 고칠 날 찾기) */
  closedDay?: (day: TripDetail["days"][number]) => boolean;
}) {
  // 접어 두면 한 줄 — 달력이 Day 목록을 아래로 밀어내지 않게 (기기에 기억)
  const [foldRaw, setFold] = useLocalStorageString("gotrip:plan-calendar-folded");
  const folded = foldRaw === "1";
  const lead = new Date(days[0].date).getUTCDay();
  const bloom = (iso: string) => {
    const p = timezone === "Asia/Tokyo" ? sakuraOn(iso, sakuraNear?.(iso) ?? null)?.phase : undefined;
    return p === "full" ? "full" : p === "blooming" ? "blooming" : null;
  };
  const anyBloom = days.some((d) => bloom(d.date.slice(0, 10)));
  const wetOn = (iso: string) => isWet(weather?.[iso]);
  const anyWet = days.some((d) => wetOn(d.date.slice(0, 10)));
  const shut = days.map((d) => !!closedDay?.(d));
  const hol = days.map((d) => holidayOn(timezone, d.date.slice(0, 10))?.kind);
  const cityStart = cities?.map((c, i) => (c && c !== cities[i - 1] ? c : null));
  const labels = !!cityStart || !!noStay?.some(Boolean) || !!outCities?.some(Boolean) || !!areaNames?.some(Boolean) || days.some((d) => d.title);
  return (
    <div role="group" aria-label="날짜로 이동" className="mb-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-2">
      <button
        type="button"
        onClick={() => setFold(folded ? "0" : "1")}
        aria-expanded={!folded}
        className={cn(
          "pressable w-full min-h-9 px-1.5 flex items-center gap-1.5 text-micro font-semibold text-[var(--color-text-3)] hover:text-[var(--color-text-2)]",
          !folded && "mb-1",
        )}
      >
        <ChevronDown aria-hidden className={cn("w-3.5 h-3.5 shrink-0 transition-transform", folded && "-rotate-90")} />
        달력
        <span className="font-normal tabular-nums text-[var(--color-text-4)]">
          {formatDayMarker(days[0].date)} – {formatDayMarker(days[days.length - 1].date)}
        </span>
        <span className="ml-auto font-normal">{folded ? "펼치기" : "접기"}</span>
      </button>
      {!folded && (
      <>
      <div className="grid grid-cols-7 text-center text-micro text-[var(--color-text-4)] pb-1" aria-hidden>
        {WD.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {Array.from({ length: lead }, (_, i) => (
          <div key={`b${i}`} aria-hidden />
        ))}
        {days.map((d, idx) => {
          const date = new Date(d.date);
          const holiday = holidayOn(timezone, d.date.slice(0, 10));
          const n = d.items.length;
          const sakura = bloom(d.date.slice(0, 10));
          const wet = wetOn(d.date.slice(0, 10));
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onJump(idx)}
              aria-label={`Day ${idx + 1} ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일${holiday ? ` ${holiday.name}` : ""}${n ? ` 장소 ${n}곳` : ""}${sakura === "full" ? " 벚꽃 만개 무렵(평년)" : sakura === "blooming" ? " 벚꽃 피기 시작(평년)" : ""}${wet ? ` ${weather![d.date.slice(0, 10)].label} 예보` : ""}${shut[idx] ? " 휴무인 곳 있음" : ""}${d.title ? ` ${d.title}` : ""}${noStay?.[idx] ? " 숙소 예약 없음" : cityStart?.[idx] ? ` ${cityStart[idx]} 숙박 시작` : outCities?.[idx] ? ` ${outCities[idx]} 가는 날` : !d.title && areaNames?.[idx] ? ` ${areaNames[idx]}` : ""}`}
              aria-current={idx === todayIdx ? "date" : undefined}
              className={cn(
                "pressable flex flex-col items-center justify-center rounded-[var(--radius-sm)] tabular-nums text-caption",
                labels ? "h-[3.375rem]" : "h-10",
                idx === todayIdx ? "ring-1 ring-[var(--color-cyan)] text-[var(--color-cyan)] font-bold" : "hover:bg-[var(--color-elevated)]",
                // 지난 날 — 흐린 투명도 대신 보조 글자색 (라이트 테마에서 대비가 무너지던 것)
                idx < todayIdx && "text-[var(--color-text-4)]",
                holiday && idx !== todayIdx && (holiday.kind === "holiday" ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]"),
                sakura === "full" && "bg-[color-mix(in_oklab,var(--color-danger)_16%,transparent)]",
                sakura === "blooming" && "bg-[color-mix(in_oklab,var(--color-danger)_7%,transparent)]",
              )}
            >
              {/* 달이 바뀌는 첫날·여행 첫날엔 '월/일' */}
              {date.getUTCDate() === 1 || idx === 0 ? `${date.getUTCMonth() + 1}/${date.getUTCDate()}` : date.getUTCDate()}
              <span aria-hidden className="flex gap-0.5 mt-0.5">
                <span className={cn("w-1 h-1 rounded-full", n ? "bg-[var(--color-violet)]" : "bg-transparent")} />
                {wet && <span className="w-1 h-1 rounded-full bg-[var(--color-cyan)]" />}
                {shut[idx] && <span className="w-1 h-1 rounded-full bg-[var(--color-danger)]" />}
              </span>
              {labels && (
                <span
                  className={cn(
                    "mt-0.5 h-3 max-w-full truncate text-[10px] max-[359px]:text-[9px] leading-3 font-normal",
                    noStay?.[idx] ? "text-[var(--color-amber)]" : d.title ? "text-[var(--color-text-2)]" : cityStart?.[idx] || !outCities?.[idx] ? "text-[var(--color-text-3)]" : "text-[var(--color-cyan)]",
                  )}
                >
                  {noStay?.[idx] ? "숙소 ?" : (d.title ? shortTitle(d.title) : cityStart?.[idx] ?? outCities?.[idx] ?? areaNames?.[idx] ?? "")}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {(anyBloom || anyWet || hol.some(Boolean) || shut.includes(true)) && (
        <p className="mt-1.5 px-1 text-micro text-[var(--color-text-4)]">
          {[
            hol.includes("holiday") && <span key="h"><span className="text-[var(--color-danger)]">빨강</span> 공휴일</span>,
            hol.includes("season") && <span key="s"><span className="text-[var(--color-amber)]">주황</span> 연휴·붐빔·휴관 많은 날</span>,
            anyBloom && <span key="b">분홍 = 평년 벚꽃 (진할수록 만개 무렵 · 해마다 1~2주 차이)</span>,
            anyWet && (
              <span key="w">
                <span className="inline-block w-1 h-1 rounded-full bg-[var(--color-cyan)] align-middle" /> 비 예보 ·{" "}
                <span className="inline-block w-1 h-1 rounded-full bg-[var(--color-violet)] align-middle" /> 장소 있는 날
              </span>
            ),
            shut.includes(true) && (
              <span key="c">
                <span className="inline-block w-1 h-1 rounded-full bg-[var(--color-danger)] align-middle" /> 휴무인 곳이 낀 날
              </span>
            ),
          ]
            .filter(Boolean)
            .flatMap((x, i) => (i ? [" · ", x] : [x]))}
        </p>
      )}
      </>
      )}
    </div>
  );
}
