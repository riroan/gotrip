// Trip 도메인 공용 헬퍼.
// 날짜 포맷·요일 라벨·"오늘이 어느 Day 인지" 등 trip 단위 화면에서 반복되는 함수들.
import { dateFormat } from "@/lib/intl";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { TZ_REGION } from "@/lib/timezone";

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

// "M.D 요" 한 줄 마커. ISO 문자열 또는 Date 모두 허용.
// UTC 기준 — Day.date 가 UTC 자정으로 저장되므로 timezone shift 없이 의도된 날짜 출력.
export function formatDayMarker(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return `${date.getUTCMonth() + 1}.${date.getUTCDate()} ${WEEKDAY[date.getUTCDay()]}`;
}

// Trip.timezone 기준의 "오늘" 이 days 의 몇 번째 인덱스인지. 일치 없으면 -1.
// Day.date 는 UTC 자정으로 저장된 해당 날짜 — 현지 기준 YYYY-MM-DD 와 매칭.
export function todayDayIndex(
  days: TripDetail["days"],
  timezone: string,
): number {
  try {
    const fmt = dateFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const localISO = fmt.format(new Date());
    for (let i = 0; i < days.length; i += 1) {
      if (days[i].date.slice(0, 10) === localISO) return i;
    }
    return -1;
  } catch {
    return -1;
  }
}

// Trip 상세 탭. 서버 컴포넌트(page.tsx)에서도 쓰므로 "use client" 모듈이 아닌 여기 둠.
export type TripTabValue = "plan" | "today" | "booking" | "checklist" | "expense";

const TAB_VALUES: ReadonlyArray<TripTabValue> = ["plan", "today", "booking", "checklist", "expense"];

// URL ?tab= 값 검증. 모르는 값이면 null.
export function parseTripTab(v: string | null | undefined): TripTabValue | null {
  return TAB_VALUES.includes(v as TripTabValue) ? (v as TripTabValue) : null;
}

/** 주소의 ?record=1&amount=540&memo=로손&cash=1 — 채워만 두고 저장은 직접 눌러야 함. 없으면 null */
export function parseRecord(q: Record<string, unknown>): { amount?: string; memo?: string; cash: boolean } | null {
  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  return q.record === "1" ? { amount: text(q.amount, 30), memo: text(q.memo, 200), cash: q.cash === "1" } : null;
}

export type SharedSpot = { name: string; link: string | null };

/** 다른 앱에서 공유해 온 장소 (?spot=1&title=&text=&url=) — 이름과 링크로 나눔. 저장은 직접 눌러야 함. 없으면 null */
export function parseSpot(q: Record<string, unknown>): SharedSpot | null {
  if (q.spot !== "1") return null;
  const all = [q.url, q.text, q.title].map((v) => (typeof v === "string" ? v.slice(0, 2000) : ""));
  const link = all.map((v) => /https?:\/\/\S+/.exec(v)?.[0]).find((v) => !!v) ?? null;
  const words = [all[2], all[1], all[0]]
    .flatMap((v) => v.replace(/https?:\/\/\S+/g, "").split(/\n+/))
    .map((v) => v.trim())
    .find((v) => v.length > 0);
  return link || words ? { name: (words ?? "").slice(0, 100), link } : null;
}

// 여행 상태 — 홈 목록 그룹핑·배지용. Trip.timezone 기준 "오늘" 로 판단.
// startDate/endDate 는 UTC 자정으로 저장된 날짜 (formatDayMarker 와 같은 규약).
export type TripStatus =
  | { kind: "ongoing"; dayNumber: number; totalDays: number }
  | { kind: "upcoming"; daysUntil: number }
  | { kind: "past" };

const DAY_MS = 86_400_000;

function localTodayUtcMs(timezone: string, now: Date): number {
  let iso: string;
  try {
    iso = dateFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    iso = now.toISOString().slice(0, 10);
  }
  return Date.parse(`${iso}T00:00:00Z`);
}

export function tripStatus(
  startDate: Date | string,
  endDate: Date | string,
  timezone: string,
  now: Date = new Date(),
): TripStatus {
  const start = Date.parse(new Date(startDate).toISOString().slice(0, 10) + "T00:00:00Z");
  const end = Date.parse(new Date(endDate).toISOString().slice(0, 10) + "T00:00:00Z");
  const today = localTodayUtcMs(timezone, now);
  if (today < start) {
    return { kind: "upcoming", daysUntil: Math.round((start - today) / DAY_MS) };
  }
  if (today > end) return { kind: "past" };
  return {
    kind: "ongoing",
    dayNumber: Math.round((today - start) / DAY_MS) + 1,
    totalDays: Math.round((end - start) / DAY_MS) + 1,
  };
}

// "Asia/Tokyo" → "일본" (헤더·카드 표시용). 표에 없는 시간대만 도시 이름 그대로 ("America/Chicago" → "Chicago")
export function timezoneCity(tz: string): string {
  return TZ_REGION[tz]?.[0] ?? (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}
