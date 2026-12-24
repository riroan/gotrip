"use client";

// 여행 예산 — 한 달 살기 같은 긴 여행에서 "이 페이스면 괜찮나?" 를 바로.
// 사용률 막대 + 남은 날 하루 평균 쓸 수 있는 금액 + 지금 페이스면 총액(초과 경고).
import { dateFormat } from "@/lib/intl";
import { formToTop } from "@/lib/reveal";
import { memo, useState } from "react";
import { useUpdateTripBudget, type TripDetail } from "@/lib/hooks/use-trip-data";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { budgetStatus, defaultCurrency, formatMoney, totalsByCurrency } from "@/lib/money";
import { useQuery } from "@tanstack/react-query";
import { BedDouble, ChevronDown, History, type LucideIcon } from "lucide-react";
import { pastToItems, type PastSpend } from "@/lib/past-spend";
import { rankStays, stayTotal } from "@/lib/stay-options";
import { chipClass } from "@/components/ui";
import { DAILY, planRows, planTotal, roundMoney, type BudgetPlan } from "@/lib/budget-plan";
import { CATEGORIES } from "./expense-categories";
import { cn } from "@/lib/utils";

function localDate(tz: string, at: Date): string {
  try {
    return dateFormat("en-CA", { timeZone: tz }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

export const BudgetCard = memo(function BudgetCard({ trip }: { trip: TripDetail }) {
  const update = useUpdateTripBudget(trip.id);
  const now = useNowMinute();
  const [editing, setEditing] = useState(false);
  const localCur = defaultCurrency(trip.timezone);
  const rates = useKrwRates([...trip.expenses.map((e) => e.currency), trip.budgetCurrency ?? localCur]);

  const plan = trip.budgetPlan ?? null;
  const n = trip.days.length;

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
      <BudgetForm
        trip={trip}
        days={n}
        localCur={localCur}
        initial={trip.budgetAmount && trip.budgetCurrency ? { amount: trip.budgetAmount, currency: trip.budgetCurrency, plan } : null}
        onSave={(b) => {
          update.mutate(b);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  const budget = { amount: trip.budgetAmount, currency: trip.budgetCurrency, stay: plan?.stay };
  // 서버 렌더에선 now 가 없음 → 오늘 = 여행 시작일로 보고 계산 (hydration 후 갱신)
  const today = now ? localDate(trip.timezone, now) : trip.startDate.slice(0, 10);
  const s = budgetStatus(
    budget,
    trip.expenses,
    { start: trip.startDate.slice(0, 10), end: trip.endDate.slice(0, 10), today },
    rates ?? {},
  );
  const fmt = (v: number) => formatMoney(Math.round(v), budget.currency);
  const krw = (c: string) => (c === "KRW" ? 1 : rates?.[c]);
  const rows = plan
    ? planRows(plan, budget.currency, trip.expenses, { total: n, start: trip.startDate, elapsed: today < trip.startDate.slice(0, 10) ? 0 : Math.min(n, n - s.daysLeft + 1) }, (v, from) => {
        const [a, b] = [krw(from), krw(budget.currency)];
        return a && b ? (v * a) / b : null;
      })
    : [];
  const fast = rows.filter((r) => r.fast && r.plan > 0);
  const over = s.remaining < 0;
  const missing = totalsByCurrency(trip.expenses.filter((e) => s.unconverted.includes(e.currency)))
    .map(([c, v]) => formatMoney(v, c))
    .join(" · ");
  const missingLine = rates ? `${missing} 은 환율을 못 받아서 아직 못 더했어` : `${missing} 환율 확인 중`;
  const paceOver = s.projected != null && s.projected > budget.amount * 1.02;
  const barColor = over ? "var(--color-danger)" : s.pct >= 80 || paceOver ? "var(--color-amber)" : "var(--color-cyan)";

  return (
    <section aria-label="여행 예산" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5">
      <div className="flex items-baseline justify-between">
        <div className="text-micro font-semibold text-[var(--color-text-3)]">예산 {fmt(budget.amount)}</div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="pressable tap-target tap-text text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
        >
          수정
        </button>
      </div>
      <div className="mt-1 flex items-baseline gap-2 tabular-nums">
        <span className="text-heading font-bold">{fmt(s.spent)}</span>
        <span className="text-caption text-[var(--color-text-3)]">
          {Math.round(s.pct)}%{missing ? " 넘게" : ""} 사용
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-[var(--color-elevated)] overflow-hidden" aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, s.pct)}%`, background: barColor }} />
      </div>
      <ul className="mt-2 flex flex-col gap-0.5 text-caption tabular-nums">
        <li className={cn(over ? "text-[var(--color-danger)]" : "text-[var(--color-text-2)]")}>
          {/* 못 더한 지출이 있으면 '얼마 남음·예산 안' 은 틀린 안심 */}
          {over ? `${fmt(-s.remaining)}${missing ? " 넘게" : ""} 초과` : missing ? missingLine : `${fmt(s.remaining)} 남음`}
          {!missing && s.daysLeft > 0 && s.perDayLeft != null && !over && (
            <span className="text-[var(--color-text-3)]">
              {" "}
              · 남은 {s.daysLeft}일 하루 {fmt(Math.max(0, s.perDayLeft))}까지{plan?.stay ? " (숙소 빼고)" : ""}
            </span>
          )}
        </li>
        {over && missing && <li className="text-[var(--color-text-3)]">{missingLine}</li>}
        {/* 환율 받는 동안 둘째 줄 자리 — 받고 나서 아래가 안 밀리게 */}
        {missing && !rates && !over && s.daysLeft > 0 && <li aria-hidden className="invisible">.</li>}
        {!missing && s.projected != null && s.daysLeft > 0 && (
          <li className={paceOver ? "text-[var(--color-amber)]" : "text-[var(--color-text-3)]"}>
            지금 페이스면 총 {fmt(s.projected)}
            {over ? "" : paceOver ? " — 예산 넘을 것 같아" : " — 예산 안"}
          </li>
        )}
      </ul>
      {rows.length > 0 && (
        <details className="group mt-2 border-t border-[var(--color-line)]">
          <summary className="pressable cursor-pointer list-none [&::-webkit-details-marker]:hidden min-h-11 flex items-center gap-1.5 text-caption">
            <ChevronDown aria-hidden className="w-4 h-4 shrink-0 -rotate-90 transition-transform group-open:rotate-0 text-[var(--color-text-3)]" />
            항목별
            {fast.length > 0 && <span className="min-w-0 truncate text-[var(--color-amber)]">— {fast.map((r) => label(r.category)).join("·")} 빨리 쓰는 중</span>}
          </summary>
          <ul className="flex flex-col gap-3 pb-1">
            {rows.map((r) => {
              const C = CATEGORIES.find((c) => c.value === r.category)!;
              const color = r.spent > r.plan ? "var(--color-danger)" : r.fast ? "var(--color-amber)" : "var(--color-cyan)";
              return (
                <li key={r.category} className="text-caption tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <C.Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                    <span className="flex-1">{C.label}</span>
                    <span className="whitespace-nowrap">
                      {fmt(r.spent)} <span className="text-[var(--color-text-3)]">{r.plan > 0 ? `/ ${fmt(r.plan)}` : "— 안 잡음"}</span>
                    </span>
                  </div>
                  {r.plan > 0 && (
                    <div className="mt-1 h-1.5 rounded-full bg-[var(--color-elevated)] overflow-hidden" aria-hidden>
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, r.pct)}%`, background: color }} />
                    </div>
                  )}
                  {r.daily && (
                    <div className="mt-0.5 text-micro text-[var(--color-text-3)]">
                      하루 {fmt(r.daily.plan)}
                      {r.daily.now != null && r.spent > 0 && <span style={r.fast ? { color } : undefined}> · 지금까지 하루 {fmt(r.daily.now)}</span>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
});

const label = (c: string) => CATEGORIES.find((x) => x.value === c)?.label ?? "기타";

// 짜는 순서 — 큰 것(숙소)부터, 날마다 쓰는 것, 나머지
const PLAN_ORDER: { c: string; hint: string }[] = [
  { c: "stay", hint: "관리비·청소비까지" },
  { c: "food", hint: "외식·카페" },
  { c: "living", hint: "장보기·빨래·생필품" },
  { c: "transport", hint: "전철·버스" },
  { c: "sight", hint: "입장권·당일치기" },
  { c: "shopping", hint: "" },
  { c: "etc", hint: "항공권·보험·통신" },
];

type Budget = { amount: number; currency: string; plan?: BudgetPlan | null };

function FillButton({ Icon, title, sub, onClick }: { Icon: LucideIcon; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="pressable w-full min-h-12 px-3 py-2 flex items-center gap-2.5 rounded-[var(--radius-md)] border border-dashed border-[var(--color-line-2)] text-left">
      <Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
      <span className="min-w-0">
        <span className="block text-body-s font-semibold text-[var(--color-cyan)]">{title}</span>
        <span className="block truncate text-caption text-[var(--color-text-3)] tabular-nums">{sub}</span>
      </span>
    </button>
  );
}

// 총액만 정하거나 항목별로 짜서 합치기 (긴 여행은 항목별이 기본 — "한 달에 얼마면 되지?")
function BudgetForm({ trip, days, localCur, initial, onSave, onCancel }: { trip: TripDetail; days: number; localCur: string; initial: Budget | null; onSave: (b: Budget | null) => void; onCancel: () => void }) {
  const [cur, setCur] = useState(initial?.currency ?? localCur);
  const [byItem, setByItem] = useState(initial ? !!initial.plan : days >= 14);
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  // 화면 값 — 날마다 쓰는 항목은 하루치
  const [items, setItems] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initial?.plan ?? {}).map(([c, v]) => [c, String(Math.round((v ?? 0) / (DAILY.includes(c) ? days : 1)))])),
  );
  const all = trip.stayOptions ?? [];
  const rates = useKrwRates([cur, localCur, ...all.map((o) => o.currency)]);
  const krwOf = (c: string) => (c === "KRW" ? 1 : rates?.[c]);
  // 통화를 바꾸면 적어 둔 금액도 같이 (예전엔 ¥10,000 이 그대로 ₩10,000). 환율을 모르면 숫자는 그대로
  function switchCur(next: string) {
    const [a, b] = [krwOf(cur), krwOf(next)];
    setCur(next);
    if (next === cur || !a || !b) return;
    const conv = (v: string) => (num(v) > 0 ? String(roundMoney((num(v) * a) / b)) : v);
    setAmount(conv);
    setItems((v) => Object.fromEntries(Object.entries(v).map(([c, x]) => [c, conv(x)])));
  }
  // 아는 금액부터 — 같은 나라로 갔던 여행의 하루 지출, 정했거나 제일 싼 숙소 후보
  const pastQ = useQuery({
    queryKey: ["past-spend", trip.id],
    queryFn: async () => {
      const res = await fetch(`/api/expenses/past?tripId=${trip.id}`);
      if (!res.ok) throw new Error("past failed");
      return (await res.json()) as PastSpend | null;
    },
    enabled: byItem,
    staleTime: 5 * 60_000,
  });
  // 다른 통화로 적은 후보도 같이 견줌 — 환율을 모르면 같은 통화만
  const toCur = (v: number, from: string) => {
    if (from === cur) return v;
    const [a, b] = [krwOf(from), krwOf(cur)];
    return a && b ? roundMoney((v * a) / b) : null;
  };
  const p = pastQ.data;
  const past =
    p && toCur(1000, p.currency) != null
      ? { ...p, currency: cur, perDay: Object.fromEntries(Object.entries(p.perDay).map(([c, v]) => [c, toCur(v, p.currency) ?? 0])) }
      : null;
  const options = all.filter((o) => toCur(1000, o.currency) != null);
  const stay = options.find((o) => trip.bookings.some((b) => b.kind === "stay" && b.title === o.name)) ?? rankStays(options, days - 1, toCur)[0]?.option;
  const stayCost = stay ? Math.round(toCur(stayTotal(stay, days - 1), stay.currency) ?? 0) : 0;
  const fill = (vals: Record<string, number>) => setItems((v) => ({ ...v, ...Object.fromEntries(Object.entries(vals).map(([c, n]) => [c, String(n)])) }));
  const num = (v: string | undefined) => Number((v ?? "").replace(/,/g, "")) || 0;
  const plan: BudgetPlan = Object.fromEntries(
    PLAN_ORDER.flatMap(({ c }) => (num(items[c]) > 0 ? [[c, num(items[c]) * (DAILY.includes(c) ? days : 1)]] : [])),
  );
  const total = byItem ? planTotal(plan) : num(amount);
  const krw = cur !== "KRW" && rates?.[cur] ? total * rates[cur] : null;
  const inputClass =
    "h-11 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] font-bold tabular-nums outline-none focus:border-[var(--color-cyan)]";
  return (
    <form
      ref={formToTop}
      onSubmit={(e) => {
        e.preventDefault();
        if (total > 0) onSave({ amount: total, currency: cur, plan: byItem ? plan : null });
      }}
      aria-label="여행 예산"
      className="scroll-mt-[calc(env(safe-area-inset-top)+12px)] md:scroll-mt-28 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5 flex flex-col gap-2.5"
    >
      <div className="flex items-center gap-1.5">
        <span className="flex-1 text-micro font-semibold text-[var(--color-text-3)]">여행 전체 예산</span>
        {[...new Set([localCur, "KRW", cur])].map((c) => (
          <button key={c} type="button" onClick={() => switchCur(c)} aria-pressed={cur === c} className={chipClass(cur === c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5" role="group" aria-label="짜는 방법">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" onClick={() => setByItem(v)} aria-pressed={byItem === v} className={cn(chipClass(byItem === v), "flex-1")}>
            {v ? "항목별로 짜기" : "총액만"}
          </button>
        ))}
      </div>
      {byItem && (past || stayCost > 0) && (
        <div className="flex flex-col gap-1.5">
          {past && (
            <FillButton Icon={History} title="지난 여행만큼 채우기" sub={`하루 ${formatMoney(Math.round(DAILY.reduce((a, c) => a + (past.perDay[c] ?? 0), 0)), cur)} · ${past.title}`} onClick={() => fill(pastToItems(past, days))} />
          )}
          {stay && stayCost > 0 && num(items.stay) !== stayCost && (
            <FillButton Icon={BedDouble} title={`숙소 ${formatMoney(stayCost, cur)} 넣기`} sub={`${stay.name} · ${days - 1}박 총액`} onClick={() => fill({ stay: stayCost })} />
          )}
        </div>
      )}
      {byItem ? (
        <ul className="flex flex-col gap-1.5">
          {PLAN_ORDER.map(({ c, hint }) => {
            const C = CATEGORIES.find((x) => x.value === c)!;
            const daily = DAILY.includes(c);
            return (
              <li key={c} className="flex items-center gap-2">
                <C.Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                <label htmlFor={`bp-${c}`} className="flex-1 min-w-0 leading-tight">
                  <span className="block text-body-s">{C.label}</span>
                  {/* 하루치를 적으면 한 달 합계가 그 자리에 */}
                  <span className="block truncate text-micro text-[var(--color-text-3)] tabular-nums">
                    {daily && plan[c] ? `${days}일 ${formatMoney(plan[c]!, cur)}` : hint}
                  </span>
                </label>
                <span className="shrink-0 w-7 text-right text-micro text-[var(--color-text-3)]">{daily ? "하루" : "전체"}</span>
                <input
                  id={`bp-${c}`}
                  value={items[c] ?? ""}
                  onChange={(e) => setItems((v) => ({ ...v, [c]: e.target.value.replace(/[^\d.,]/g, "") }))}
                  inputMode="decimal"
                  enterKeyHint="next"
                  placeholder="0"
                  className={cn(inputClass, "w-[7.5rem] shrink-0 text-right")}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
          inputMode="decimal"
          enterKeyHint="done"
          placeholder="예: 300000"
          aria-label="예산 금액"
          autoFocus
          className={cn(inputClass, "w-full")}
        />
      )}
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 tabular-nums" aria-live="polite">
          {total > 0 && (
            <>
              {byItem && <div className="font-bold">{formatMoney(total, cur)}</div>}
              <div className="text-micro text-[var(--color-text-3)]">
                {krw != null && `≈ ${formatMoney(Math.round(krw / 1000) * 1000, "KRW")} · `}{byItem && plan.stay ? "숙소 빼고 " : ""}하루 {formatMoney(Math.round((total - (byItem ? (plan.stay ?? 0) : 0)) / days), cur)}
              </div>
            </>
          )}
        </div>
        <button
          type="submit"
          disabled={!(total > 0)}
          className="pressable shrink-0 h-11 px-4 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] font-semibold disabled:opacity-40"
        >
          저장
        </button>
      </div>
      <div className="flex items-center justify-end gap-3">
        {initial && (
          <button type="button" onClick={() => onSave(null)} className="pressable tap-target text-micro text-[var(--color-danger)]">
            예산 지우기
          </button>
        )}
        <button type="button" onClick={onCancel} className="pressable tap-target text-micro text-[var(--color-text-3)]">
          취소
        </button>
      </div>
    </form>
  );
}
