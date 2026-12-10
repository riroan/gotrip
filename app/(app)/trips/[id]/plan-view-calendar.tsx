"use client";

// 한 달 달력 — 2주+ 여행의 Plan 맨 위. 30개 Day 박스를 스크롤로 뒤지지 않고 날짜를 눌러 바로 이동.
// 장소가 있는 날은 점, 공휴일은 빨강·연휴 시즌은 주황 숫자, 오늘은 테두리. 요일 칸에 맞춰 첫 주 앞은 비움.
import { holidayOn } from "@/lib/holidays";
import { sakuraOn } from "@/lib/sakura";
import { cn } from "@/lib/utils";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

const WD = ["일", "월", "화", "수", "목", "금", "토"];

export function MonthCalendar({
  days,
  timezone,
  todayIdx,
  onJump,
  sakuraNear,
}: {
  days: TripDetail["days"];
  timezone: string;
  todayIdx: number;
  onJump: (idx: number) => void;
  /** 일본 봄 여행: 평년 벚꽃 만개 무렵을 분홍 배경으로 (숙소·장소 좌표 기준 가까운 대도시) */
  sakuraNear?: { lat: number | null; lng: number | null } | null;
}) {
  const lead = new Date(days[0].date).getUTCDay();
  const bloom = (iso: string) => {
    const p = timezone === "Asia/Tokyo" ? sakuraOn(iso, sakuraNear ?? null)?.phase : undefined;
    return p === "full" ? "full" : p === "blooming" ? "blooming" : null;
  };
  const anyBloom = days.some((d) => bloom(d.date.slice(0, 10)));
  return (
    <div role="group" aria-label="날짜로 이동" className="mb-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-2">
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
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onJump(idx)}
              aria-label={`Day ${idx + 1} ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일${holiday ? ` ${holiday.name}` : ""}${n ? ` 장소 ${n}곳` : ""}${sakura === "full" ? " 벚꽃 만개 무렵(평년)" : sakura === "blooming" ? " 벚꽃 피기 시작(평년)" : ""}`}
              aria-current={idx === todayIdx ? "date" : undefined}
              className={cn(
                "pressable h-10 flex flex-col items-center justify-center rounded-[var(--radius-sm)] tabular-nums text-caption",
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
              <span
                aria-hidden
                className={cn("w-1 h-1 rounded-full mt-0.5", n ? "bg-[var(--color-violet)]" : "bg-transparent")}
              />
            </button>
          );
        })}
      </div>
      {anyBloom && (
        <p className="mt-1.5 px-1 text-micro text-[var(--color-text-4)]">분홍 = 평년 벚꽃 (진할수록 만개 무렵 · 해마다 1~2주 차이)</p>
      )}
    </div>
  );
}
