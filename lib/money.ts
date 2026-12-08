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
};

export function defaultCurrency(timezone: string): string {
  if (TZ_CURRENCY[timezone]) return TZ_CURRENCY[timezone];
  if (timezone.startsWith("Europe/")) return "EUR";
  if (timezone.startsWith("America/")) return "USD";
  return "KRW";
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("ko-KR", {
      style: "currency",
      currency,
      maximumFractionDigits: ["KRW", "JPY", "VND", "TWD"].includes(currency) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("ko-KR")} ${currency}`;
  }
}

// 통화별 합계, 큰 금액 순 (같은 통화끼리만)
export function totalsByCurrency(items: { amount: number; currency: string }[]): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const it of items) m.set(it.currency, (m.get(it.currency) ?? 0) + it.amount);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

// 경비 정산 공유 텍스트 — "도쿄 경비 / 총 … / 3명 → 1인당 … / 날짜별 …"
export function expenseSummaryText(
  title: string,
  expenses: { amount: number; currency: string; spentOn: string }[],
  people: number,
  dayLabel: (isoDate: string) => string,
): string {
  const lines = [`${title} 경비`];
  const totals = totalsByCurrency(expenses);
  lines.push(`총 ${totals.map(([c, s]) => formatMoney(s, c)).join(" · ")}`);
  if (people > 1) lines.push(`${people}명 → 1인당 ${totals.map(([c, s]) => formatMoney(s / people, c)).join(" · ")}`);
  const byDay = new Map<string, typeof expenses>();
  for (const e of expenses) {
    const k = e.spentOn.slice(0, 10);
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const days = [...byDay.keys()].sort();
  if (days.length > 1) {
    lines.push("");
    for (const d of days) {
      lines.push(`${dayLabel(d)}  ${totalsByCurrency(byDay.get(d)!).map(([c, s]) => formatMoney(s, c)).join(" · ")}`);
    }
  }
  return lines.join("\n");
}
