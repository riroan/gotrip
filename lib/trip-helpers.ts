// Trip 도메인 공용 헬퍼.
// 날짜 포맷·요일 라벨·"오늘이 어느 Day 인지" 등 trip 단위 화면에서 반복되는 함수들.
import type { TripDetail } from "@/lib/hooks/use-trip-data";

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
    const fmt = new Intl.DateTimeFormat("en-CA", {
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
