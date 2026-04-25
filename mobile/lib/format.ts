// 날짜 / 시간 포맷 유틸 — 4곳에 흩어져 있던 로직 통합.

const weekday = ["일", "월", "화", "수", "목", "금", "토"] as const;

// "M.D 요일" — UTC 기반. Trip API 가 UTC 자정으로 저장하므로 UTC 로 출력.
// 예: "2026-04-25T00:00:00Z" → "4.25 토"
export function fmtMd(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

// "M.D 요일" — 로컬 Date 기준 (사용자가 picker 로 고른 Date).
// new.tsx 의 step 미리보기에 사용.
export function fmtMdLocal(d: Date | null): string {
  if (!d) return "—";
  return `${d.getMonth() + 1}.${d.getDate()} ${weekday[d.getDay()]}`;
}

// "YYYY-MM-DD" — 서버 전송용. 로컬 시간 기준 (서버가 자정으로 해석).
export function fmtYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// "HH:mm" — 24시간.
export function fmtHm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

// "HH:mm" 문자열 → 오늘 날짜의 해당 시간 Date.
export function parseHm(s: string | null, fallback = "09:00"): Date {
  const d = new Date();
  const target = s && /^\d{2}:\d{2}$/.test(s) ? s : fallback;
  const [h, m] = target.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

// 두 ISO 사이 일 수 (반올림). startDate, endDate 차이 → "N박".
export function daysBetween(a: string, b: string): number {
  const ms = new Date(b).getTime() - new Date(a).getTime();
  return Math.round(ms / 86_400_000);
}

// 현재 시각이 해당 timezone 기준 오늘일 때 일자별 인덱스 반환 (없으면 -1).
export function todayDayIndex(
  days: { date: string }[],
  timezone: string,
): number {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const local = fmt.format(new Date());
    for (let i = 0; i < days.length; i++) {
      if (days[i].date.slice(0, 10) === local) return i;
    }
    return -1;
  } catch {
    return -1;
  }
}
