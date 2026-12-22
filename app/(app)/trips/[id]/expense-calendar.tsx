"use client";

// 지출 달력 — 한 달 살기에서 "언제 많이 썼지?". 날마다 쓴 돈(주 통화)을 칸에, 많이 쓴 날일수록 진하게.
// 누르면 아래 목록이 그 날만. 접힘 상태는 기기에 기억.
import { memo, useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { compactAmount, formatMoney, spendLevels } from "@/lib/money";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { cn } from "@/lib/utils";

const WD = ["일", "월", "화", "수", "목", "금", "토"];
// 진하기 0–4 → 배경 농도(%)
const TINT = [0, 12, 24, 40, 58];

export const ExpenseCalendar = memo(function ExpenseCalendar({
  days,
  expenses,
  currency,
  todayIdx,
  selected,
  onSelect,
}: {
  days: TripDetail["days"];
  expenses: TripDetail["expenses"];
  /** 주 통화 — 통화를 섞어 더하지 않음 */
  currency: string;
  todayIdx: number;
  /** 고른 날 YYYY-MM-DD */
  selected: string | null;
  onSelect: (iso: string | null) => void;
}) {
  const [openRaw, setOpen] = useLocalStorageString("gotrip:expense-calendar");
  const open = openRaw === "1";
  const sums = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of expenses) if (e.currency === currency) m.set(e.spentOn.slice(0, 10), (m.get(e.spentOn.slice(0, 10)) ?? 0) + e.amount);
    return days.map((d) => m.get(d.date.slice(0, 10)) ?? 0);
  }, [days, expenses, currency]);
  const levels = useMemo(() => spendLevels(sums), [sums]);
  const lead = new Date(days[0].date).getUTCDay();
  return (
    <section aria-label="지출 달력" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] p-2">
      <button
        type="button"
        onClick={() => setOpen(open ? "0" : "1")}
        aria-expanded={open}
        className="pressable w-full min-h-10 px-1.5 flex items-center gap-1.5 text-caption font-semibold text-[var(--color-text-2)]"
      >
        <ChevronDown aria-hidden className={cn("w-3.5 h-3.5 shrink-0 transition-transform", !open && "-rotate-90")} />
        날마다 쓴 돈
        <span className="ml-auto text-micro font-normal text-[var(--color-text-3)]">{open ? "접기" : "달력으로 보기"}</span>
      </button>
      {open && (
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
            {days.map((d, i) => {
              const iso = d.date.slice(0, 10);
              const date = new Date(d.date);
              const v = sums[i];
              const on = selected === iso;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 ${v > 0 ? formatMoney(v, currency) : "기록 없음"}`}
                  onClick={() => onSelect(on ? null : iso)}
                  style={{ background: levels[i] ? `color-mix(in oklab, var(--color-cyan) ${TINT[levels[i]]}%, transparent)` : undefined }}
                  className={cn(
                    "pressable h-11 min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius-sm)] tabular-nums",
                    on ? "ring-2 ring-[var(--color-cyan)]" : i === todayIdx && "ring-1 ring-[var(--color-cyan)]",
                  )}
                >
                  <span className={cn("text-micro leading-none", v > 0 ? "text-[var(--color-text-2)]" : "text-[var(--color-text-4)]")}>
                    {date.getUTCDate() === 1 || i === 0 ? `${date.getUTCMonth() + 1}/${date.getUTCDate()}` : date.getUTCDate()}
                  </span>
                  <span className="text-micro leading-none font-semibold text-[var(--color-text)]">{v > 0 ? compactAmount(v) : "\u00a0"}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
});
