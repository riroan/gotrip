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
