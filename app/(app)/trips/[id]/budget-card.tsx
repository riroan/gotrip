"use client";

// 여행 예산 — 한 달 살기 같은 긴 여행에서 "이 페이스면 괜찮나?" 를 바로.
// 사용률 막대 + 남은 날 하루 평균 쓸 수 있는 금액 + 지금 페이스면 총액(초과 경고).
import { memo, useState } from "react";
import { useUpdateTripBudget, type TripDetail } from "@/lib/hooks/use-trip-data";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { budgetStatus, defaultCurrency, formatMoney } from "@/lib/money";
import { chipClass } from "@/components/ui";
import { cn } from "@/lib/utils";

function localDate(tz: string, at: Date): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

export const BudgetCard = memo(function BudgetCard({ trip }: { trip: TripDetail }) {
  const update = useUpdateTripBudget(trip.id);
  const now = useNowMinute();
  const [editing, setEditing] = useState(false);
  const localCur = defaultCurrency(trip.timezone);
  const [cur, setCur] = useState(trip.budgetCurrency ?? localCur);
  const [amount, setAmount] = useState(trip.budgetAmount ? String(trip.budgetAmount) : "");
  const rates = useKrwRates([...trip.expenses.map((e) => e.currency), trip.budgetCurrency ?? localCur]);

  function save() {
    const n = Number(amount.replace(/,/g, ""));
    if (!(n > 0)) return;
    update.mutate({ amount: n, currency: cur });
    setEditing(false);
  }

  if (editing || !trip.budgetAmount || !trip.budgetCurrency) {
    if (!editing) {
      return (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="pressable tap-target self-start text-caption text-[var(--color-cyan)]"
        >
          + 여행 예산 정하기
        </button>
      );
    }
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        aria-label="여행 예산"
        className="rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5 flex flex-col gap-2.5"
      >
        <div className="text-micro font-semibold text-[var(--color-text-3)]">여행 전체 예산</div>
        <div className="flex gap-2">
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="예: 300000"
            aria-label="예산 금액"
            autoFocus
            className="flex-1 min-w-0 h-11 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] font-bold tabular-nums outline-none focus:border-[var(--color-cyan)]"
          />
          <button
            type="submit"
            disabled={!(Number(amount.replace(/,/g, "")) > 0)}
            className="pressable shrink-0 h-11 px-4 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] font-semibold disabled:opacity-40"
          >
            저장
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {[...new Set([localCur, "KRW"])].map((c) => (
            <button key={c} type="button" onClick={() => setCur(c)} aria-pressed={cur === c} className={chipClass(cur === c)}>
              {c}
            </button>
          ))}
          <span className="flex-1" />
          {trip.budgetAmount && (
            <button
              type="button"
              onClick={() => {
                update.mutate(null);
                setEditing(false);
              }}
              className="pressable tap-target text-micro text-[var(--color-danger)]"
            >
              예산 지우기
            </button>
          )}
          <button type="button" onClick={() => setEditing(false)} className="pressable tap-target text-micro text-[var(--color-text-3)]">
            취소
          </button>
        </div>
      </form>
    );
  }

  const budget = { amount: trip.budgetAmount, currency: trip.budgetCurrency };
  // 서버 렌더에선 now 가 없음 → 오늘 = 여행 시작일로 보고 계산 (hydration 후 갱신)
  const today = now ? localDate(trip.timezone, now) : trip.startDate.slice(0, 10);
  const s = budgetStatus(
    budget,
    trip.expenses,
    { start: trip.startDate.slice(0, 10), end: trip.endDate.slice(0, 10), today },
    rates ?? {},
  );
  const fmt = (v: number) => formatMoney(Math.round(v), budget.currency);
  const over = s.remaining < 0;
  const paceOver = s.projected != null && s.projected > budget.amount * 1.02;
  const barColor = over ? "var(--color-danger)" : s.pct >= 80 || paceOver ? "var(--color-amber)" : "var(--color-cyan)";

  return (
    <section aria-label="여행 예산" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5">
      <div className="flex items-baseline justify-between">
        <div className="text-micro font-semibold text-[var(--color-text-3)]">예산 {fmt(budget.amount)}</div>
        <button
          type="button"
          onClick={() => {
            setAmount(String(budget.amount));
            setCur(budget.currency);
            setEditing(true);
          }}
          className="pressable tap-target text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
        >
          수정
        </button>
      </div>
      <div className="mt-1 flex items-baseline gap-2 tabular-nums">
        <span className="text-heading font-bold">{fmt(s.spent)}</span>
        <span className="text-caption text-[var(--color-text-3)]">{Math.round(s.pct)}% 사용</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-[var(--color-elevated)] overflow-hidden" aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, s.pct)}%`, background: barColor }} />
      </div>
      <ul className="mt-2 flex flex-col gap-0.5 text-caption tabular-nums">
        <li className={cn(over ? "text-[var(--color-danger)]" : "text-[var(--color-text-2)]")}>
          {over ? `${fmt(-s.remaining)} 초과` : `${fmt(s.remaining)} 남음`}
          {s.daysLeft > 0 && s.perDayLeft != null && !over && (
            <span className="text-[var(--color-text-3)]">
              {" "}
              · 남은 {s.daysLeft}일 하루 {fmt(s.perDayLeft)}까지
            </span>
          )}
        </li>
        {s.projected != null && s.daysLeft > 0 && (
          <li className={paceOver ? "text-[var(--color-amber)]" : "text-[var(--color-text-3)]"}>
            지금 페이스면 총 {fmt(s.projected)}
            {paceOver ? " — 예산 넘을 것 같아" : " — 예산 안"}
          </li>
        )}
        {s.unconverted.length > 0 && (
          <li className="text-micro text-[var(--color-text-4)]">{s.unconverted.join(", ")} 지출은 환율을 몰라 빠졌어</li>
        )}
      </ul>
    </section>
  );
});
