// 항목별 예산 — 숙소처럼 한 번에 나가는 돈과 식비처럼 날마다 나가는 돈을 나눠 잡기.
// 저장은 항목마다 여행 전체 금액(예산 통화)으로, 화면에선 날마다 쓰는 항목을 하루치로 보여 줌.
import { expenseCategory } from "@/lib/schemas/expense-category";

export type BudgetPlan = Partial<Record<string, number>>;

/** 하루치로 잡는 항목 */
export const DAILY = ["food", "transport", "living"];

export function parsePlan(raw: string | null | undefined): BudgetPlan | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return null;
    const out: BudgetPlan = {};
    for (const [k, n] of Object.entries(v)) if (expenseCategory.includes(k) && typeof n === "number" && n > 0) out[k] = n;
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

export function planTotal(plan: BudgetPlan): number {
  return Object.values(plan).reduce<number>((a, n) => a + (n ?? 0), 0);
}

export type PlanRow = { category: string; plan: number; spent: number; pct: number; daily: { plan: number; now: number | null } | null; fast: boolean };

/**
 * 항목마다 잡은 돈·쓴 돈. elapsed = 오늘까지 지난 날(여행 전 0).
 * fast: 잡은 돈을 넘었거나, 날마다 쓰는 항목이 3일 넘게 하루치보다 10% 넘게 나가는 중
 */
export function planRows(
  plan: BudgetPlan,
  currency: string,
  expenses: { amount: number; currency: string; category?: string | null; spentOn?: string }[],
  /** start: 여행 시작일 — 그 전에 '교통'으로 낸 항공권은 하루 교통비가 아니라 '기타'(항공권·보험·통신)로 */
  days: { total: number; elapsed: number; start?: string },
  convert: (amount: number, from: string) => number | null,
): PlanRow[] {
  const spent: Record<string, number> = {};
  for (const e of expenses) {
    const v = e.currency === currency ? e.amount : convert(e.amount, e.currency);
    const early = !!days.start && !!e.spentOn && e.spentOn.slice(0, 10) < days.start.slice(0, 10);
    const c = !e.category || (early && DAILY.includes(e.category)) ? "etc" : e.category;
    if (v != null) spent[c] = (spent[c] ?? 0) + v;
  }
  return expenseCategory
    .filter((c) => (plan[c] ?? 0) > 0 || (spent[c] ?? 0) > 0)
    .map((c) => {
      const p = plan[c] ?? 0;
      const s = spent[c] ?? 0;
      const daily = DAILY.includes(c) && p > 0 ? { plan: p / days.total, now: days.elapsed > 0 ? s / days.elapsed : null } : null;
      return {
        category: c,
        plan: p,
        spent: s,
        pct: p > 0 ? (s / p) * 100 : 100,
        daily,
        fast: s > p || (days.elapsed >= 3 && !!daily && daily.now! > daily.plan * 1.1),
      };
    });
}

/** 환율로 바꾼 금액을 계획 짜기 좋게 — 유효 숫자 세 자리 (₩94,637 → ₩94,600) */
export function roundMoney(v: number): number {
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 2);
  return Math.round(v / unit) * unit;
}
