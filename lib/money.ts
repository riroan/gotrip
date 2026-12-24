import { numberFormat } from "@/lib/intl";

// 경비 표시·합산 헬퍼. 통화끼리 섞어 더하지 않음 (환율 API 없이 통화별 합계만).

// 여행지 시간대 → 현지 통화 기본값
const TZ_CURRENCY: Record<string, string> = {
  "Asia/Seoul": "KRW",
  "Asia/Tokyo": "JPY",
  "Asia/Taipei": "TWD",
  "Asia/Shanghai": "CNY",
  "Asia/Hong_Kong": "HKD",
  "Asia/Ho_Chi_Minh": "VND",
  "Asia/Bangkok": "THB",
  "Asia/Singapore": "SGD",
  "Asia/Manila": "PHP",
  "Europe/London": "GBP",
  "America/Vancouver": "CAD",
  "America/Toronto": "CAD",
  "Australia/Sydney": "AUD",
  "Pacific/Auckland": "NZD",
  "Pacific/Guam": "USD",
  "Pacific/Saipan": "USD",
  "Pacific/Honolulu": "USD",
  "Asia/Makassar": "IDR",
};

export function defaultCurrency(timezone: string): string {
  if (TZ_CURRENCY[timezone]) return TZ_CURRENCY[timezone];
  if (timezone.startsWith("Europe/")) return "EUR";
  if (timezone.startsWith("America/")) return "USD";
  return "KRW";
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return numberFormat("ko-KR", {
      style: "currency",
      currency,
      maximumFractionDigits: ["KRW", "JPY", "VND", "TWD"].includes(currency) ? 0 : 2,
    })
      .format(amount)
      // 하이픈은 줄바꿈 자리라 "-" 와 "¥1,200" 이 다른 줄로 갈라졌음 — 빼기 기호(U+2212)는 안 갈라짐
      .replace("-", "\u2212")
      // 한국어 표기는 엔화에 "JP¥" 를 붙임(위안과 구분) — 엔화 여행에선 금액마다 군더더기라 "¥" 만
      .replace("JP¥", "¥");
  } catch {
    return `${numberFormat("ko-KR").format(amount)} ${currency}`;
  }
}

// 통화별 합계 (같은 통화끼리만) — 기록이 많은 통화 먼저, 같으면 큰 금액 순.
// 첫 번째가 화면의 주 통화라, 출발 전에 원화로 낸 항공권 한 건(₩40만)이 엔화 기록 수십 건을 밀어내지 않게
export function totalsByCurrency(items: { amount: number; currency: string }[]): Array<[string, number]> {
  const m = new Map<string, { sum: number; n: number }>();
  for (const it of items) {
    const cur = m.get(it.currency);
    m.set(it.currency, { sum: (cur?.sum ?? 0) + it.amount, n: (cur?.n ?? 0) + 1 });
  }
  return [...m.entries()].sort((a, b) => b[1].n - a[1].n || b[1].sum - a[1].sum).map(([c, v]) => [c, v.sum]);
}

// 경비 정산 공유 텍스트 — "도쿄 경비 / 총 … / 3명 → 1인당 … / 날짜별 …"
export function expenseSummaryText(
  title: string,
  expenses: { amount: number; currency: string; spentOn: string }[],
  people: number,
  dayLabel: (isoDate: string) => string,
  /** 여행 시작일 — 그 전에 낸 항공권·보증금은 '출발 전' 한 줄로 */
  start?: string,
): string {
  const lines = [`${title} 경비`];
  const totals = totalsByCurrency(expenses);
  lines.push(`총 ${totals.map(([c, s]) => formatMoney(s, c)).join(" · ")}`);
  if (people > 1) lines.push(`${people}명 → 1인당 ${totals.map(([c, s]) => formatMoney(s / people, c)).join(" · ")}`);
  const byDay = new Map<string, typeof expenses>();
  const before = start ? expenses.filter((e) => e.spentOn.slice(0, 10) < start.slice(0, 10)) : [];
  for (const e of expenses) {
    if (before.includes(e)) continue;
    const k = e.spentOn.slice(0, 10);
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const days = [...byDay.keys()].sort();
  const sum = (list: typeof expenses) => totalsByCurrency(list).map(([c, s]) => formatMoney(s, c)).join(" · ");
  if (before.length > 0) lines.push("", `출발 전  ${sum(before)}`);
  if (days.length > 10) {
    // 한 달 살기 — 날짜 30줄은 카톡에서 너무 길어 첫 기록일부터 7일씩 묶음
    if (before.length === 0) lines.push("");
    const t0 = Date.parse(`${days[0]}T00:00:00Z`);
    const weeks = new Map<number, typeof expenses>();
    for (const d of days) {
      const w = Math.floor((Date.parse(`${d}T00:00:00Z`) - t0) / (7 * 86_400_000));
      weeks.set(w, [...(weeks.get(w) ?? []), ...byDay.get(d)!]);
    }
    for (const [w, list] of [...weeks.entries()].sort((a, b) => a[0] - b[0])) {
      const from = new Date(t0 + w * 7 * 86_400_000).toISOString().slice(0, 10);
      const to = new Date(t0 + (w * 7 + 6) * 86_400_000).toISOString().slice(0, 10);
      lines.push(`${w + 1}주차 ${dayLabel(from)}–${dayLabel(to)}  ${sum(list)}`);
    }
  } else if (days.length > 1 || (days.length === 1 && before.length > 0)) {
    if (before.length === 0) lines.push("");
    for (const d of days) lines.push(`${dayLabel(d)}  ${sum(byDay.get(d)!)}`);
  }
  return lines.join("\n");
}

// 경비 CSV — 날짜·분류·메모·금액·통화 (+ 원화 환산 열은 환율을 알 때만). 엑셀이 한글을 깨뜨리지 않게 BOM.
// 수식 주입 방지: =,+,-,@ 로 시작하는 메모는 앞에 ' 를 붙임.
export function expensesToCsv(
  expenses: { amount: number; currency: string; category: string | null; memo: string | null; cash?: boolean; spentOn: string }[],
  categoryLabel: (c: string | null) => string,
  krwRate?: (currency: string) => number | undefined,
): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const withKrw = !!krwRate && expenses.every((e) => e.currency === "KRW" || krwRate(e.currency) != null);
  // 현금으로 기록한 게 하나라도 있으면 '결제' 열 (현금/카드)
  const withPay = expenses.some((e) => e.cash);
  const header = ["날짜", "분류", "메모", "금액", "통화", ...(withKrw ? ["원화 환산"] : []), ...(withPay ? ["결제"] : [])];
  const rows = [...expenses]
    .sort((a, b) => a.spentOn.localeCompare(b.spentOn))
    .map((e) => [
      e.spentOn.slice(0, 10),
      categoryLabel(e.category),
      e.memo ?? "",
      e.amount,
      e.currency,
      ...(withKrw ? [Math.round(e.amount * (e.currency === "KRW" ? 1 : krwRate!(e.currency)!))] : []),
      ...(withPay ? [e.cash ? "현금" : "카드"] : []),
    ]);
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export type BudgetStatus = {
  spent: number; // 예산 통화로 환산한 지금까지 지출
  remaining: number;
  pct: number; // 0~ (100 넘으면 초과)
  daysLeft: number; // 오늘 포함 남은 날
  perDayLeft: number | null; // 남은 날 하루 평균 쓸 수 있는 금액 (남은 날 없으면 null)
  projected: number | null; // 지금 페이스면 여행 끝날 때 총액 (여행 전·첫날 이전이면 null)
  unconverted: string[]; // 환율을 몰라 합산에서 뺀 통화
};

// 예산 대비 현황. 다른 통화 지출은 원화 환율(통화 1단위당 원화)로 예산 통화로 바꿔 더함.
// 날짜는 여행지 기준 "YYYY-MM-DD" (today 가 여행 기간 밖이면 남은 날을 그에 맞게 자름).
export function budgetStatus(
  /** stay: 숙소로 잡아 둔 돈 — 아직 안 냈으면 하루에 쓸 수 있는 돈에서 빼 둠 */
  budget: { amount: number; currency: string; stay?: number },
  expenses: { amount: number; currency: string; category?: string | null; spentOn?: string }[],
  trip: { start: string; end: string; today: string },
  krwRates: Record<string, number> = {},
): BudgetStatus {
  const toKrw = (cur: string) => (cur === "KRW" ? 1 : krwRates[cur]);
  const target = toKrw(budget.currency);
  let spent = 0;
  let stayPaid = 0;
  let fixed = 0; // 숙소·출발 전에 낸 것(항공권) — 한 번에 내는 돈이라 예측에선 하루치로 늘리지 않음
  const unconverted = new Set<string>();
  for (const e of expenses) {
    let v: number;
    if (e.currency === budget.currency) v = e.amount;
    else if (target && toKrw(e.currency)) v = (e.amount * toKrw(e.currency)!) / target;
    else {
      unconverted.add(e.currency);
      continue;
    }
    spent += v;
    if (e.category === "stay") stayPaid += v;
    if (e.category === "stay" || (e.spentOn && e.spentOn.slice(0, 10) < trip.start)) fixed += v;
  }
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  const total = day(trip.end) - day(trip.start) + 1;
  const elapsed = Math.min(total, Math.max(0, day(trip.today) - day(trip.start) + 1)); // 오늘까지 지난 날
  const daysLeft = Math.max(0, total - Math.max(0, day(trip.today) - day(trip.start)));
  const remaining = budget.amount - spent;
  const stayDue = Math.max(0, (budget.stay ?? 0) - stayPaid);
  return {
    spent,
    remaining,
    pct: budget.amount > 0 ? (spent / budget.amount) * 100 : 0,
    daysLeft: Math.min(daysLeft, total),
    perDayLeft: daysLeft > 0 ? (remaining - stayDue) / Math.min(daysLeft, total) : null,
    // 첫 1~2일은 도착·초기 장보기로 튀어서 예측이 과장됨 → 3일째부터 (짧은 여행은 마지막 날)
    projected:
      elapsed >= total ? spent : elapsed >= Math.min(3, total) ? fixed + stayDue + ((spent - fixed) / elapsed) * total : null,
    unconverted: [...unconverted],
  };
}

// 일본 면세 후보 — 같은 날 같은 가게 세전 5,000엔 이상 쇼핑. 2026.11 부터 출국 때 공항 환급 방식이라
// 기록 때 안내 + 출국 전날·당일 Today 에 모아서 보여 줌. ponytail: 세전/세후·가게 합산은 구분 안 함(대략 후보).
export const TAX_FREE_MIN_JPY = 5000;
export function isTaxFreeCandidate(e: { amount: number; currency: string; category: string | null }): boolean {
  return e.currency === "JPY" && e.category === "shopping" && e.amount >= TAX_FREE_MIN_JPY;
}

// 지갑에 남은 현금 = 넣은 누계(ATM·환전) − 그 통화로 현금 결제한 경비 합
export function cashSpent(expenses: { amount: number; currency: string; cash?: boolean }[], currency: string): number {
  return expenses.reduce((a, e) => (e.cash && e.currency === currency ? a + e.amount : a), 0);
}

/**
 * 요즘 하루에 쓰는 현금 — 오늘까지 최근 days 일(여행 시작 전은 빼고) 평균. 지갑이 며칠치인지 어림하는 용.
 * 첫날·둘째 날은 기록이 적어 들쭉날쭉하니 3일째부터.
 */
export function cashPerDay(
  expenses: { amount: number; currency: string; cash?: boolean; spentOn: string }[],
  currency: string,
  range: { start: string; today: string },
  days = 7,
): number | null {
  const at = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000;
  const today = at(range.today);
  const n = Math.min(days, today - at(range.start) + 1);
  if (!(n >= 3)) return null;
  const sum = expenses
    .filter((e) => e.cash && e.currency === currency && at(e.spentOn) <= today && at(e.spentOn) > today - n)
    .reduce((a, e) => a + e.amount, 0);
  return sum > 0 ? sum / n : null;
}

/** 좁은 칸용 짧은 숫자 — 12,300 → "1.2만", 980 → "980" */
export function compactAmount(v: number): string {
  if (v >= 10000) return `${(v / 10000).toFixed(v >= 100000 ? 0 : 1).replace(/\.0$/, "")}만`;
  return numberFormat("ko-KR").format(Math.round(v));
}

/** 날마다 쓴 돈 → 진하기 0–4. 숙소비 낸 하루가 나머지를 다 옅게 만들지 않게 쓴 날들의 순위(사분위)로 */
export function spendLevels(sums: number[]): number[] {
  const spent = sums.filter((v) => v > 0).sort((a, b) => a - b);
  return sums.map((v) => (v > 0 ? Math.min(4, 1 + Math.floor((spent.filter((x) => x < v).length / spent.length) * 4)) : 0));
}

/**
 * 요즘 더 쓰는지 — 어제까지 최근 N일과 그 전 N일 (길어야 7일). 오늘은 아직 안 끝나서 빼고, 숙소비도 뺌.
 * @param dayIdx 오늘이 여행 며칠째인지 (0부터) · @returns 견줄 날이 3일씩도 없거나 한쪽 기록이 없으면 null
 */
export function spendTrend(
  expenses: { amount: number; currency: string; category?: string | null; spentOn: string }[],
  currency: string,
  start: string,
  dayIdx: number,
): { days: number; pct: number; category: string | null } | null {
  const days = Math.min(7, Math.floor(dayIdx / 2));
  if (days < 3) return null;
  const at = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000;
  const diff = new Map<string, number>();
  let now = 0;
  let prev = 0;
  for (const e of expenses) {
    if (e.currency !== currency || e.category === "stay") continue;
    const ago = dayIdx - (at(e.spentOn) - at(start)); // 어제 = 1
    if (ago < 1 || ago > days * 2) continue;
    const recent = ago <= days;
    if (recent) now += e.amount;
    else prev += e.amount;
    const c = e.category ?? "etc";
    diff.set(c, (diff.get(c) ?? 0) + (recent ? e.amount : -e.amount));
  }
  if (prev === 0 || now === 0) return null;
  const pct = ((now - prev) / prev) * 100;
  // 그 방향으로 가장 크게 움직인 분류
  const top = [...diff].sort((a, b) => (pct > 0 ? b[1] - a[1] : a[1] - b[1]))[0];
  return { days, pct, category: top && Math.sign(top[1]) === Math.sign(pct) ? top[0] : null };
}
