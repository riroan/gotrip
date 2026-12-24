// 숙소 후보 비교 — 월세만 보면 싸 보여도 관리비·광열비·청소비까지 더하면 순서가 바뀜.
import type { StayOption } from "@/lib/schemas/stay-option";
import { formatMoney } from "@/lib/money";

export const MAX_STAY_OPTIONS = 20;

/** 여행 전체 숙박비 (보증금 빼고). '한 달' 은 30박 기준 */
export function stayTotal(o: StayOption, nights: number): number {
  const units = o.per === "night" ? nights : o.per === "month" ? nights / 30 : o.nights ? nights / o.nights : 1;
  const unitCost = o.rent + (o.per === "total" ? 0 : (o.utility ?? 0));
  return Math.round(unitCost * units + (o.once ?? 0));
}

export type RankedStay = { option: StayOption; total: number; perNight: number; /** 제일 싼 곳보다 얼마나 더 (같은 통화로) */ more: number | null };

/** 싼 순서. convert 는 기준 통화로 바꿈 — 환율을 모르면 null 이고 뒤로 */
export function rankStays(options: StayOption[], nights: number, convert: (amount: number, from: string) => number | null): RankedStay[] {
  const rows = options.map((option) => {
    const total = stayTotal(option, nights);
    return { option, total, perNight: Math.round(total / Math.max(1, nights)), base: convert(total, option.currency) };
  });
  rows.sort((a, b) => (a.base ?? Infinity) - (b.base ?? Infinity) || a.option.name.localeCompare(b.option.name));
  const min = rows[0]?.base ?? null;
  return rows.map(({ base, ...r }) => ({ ...r, more: base != null && min != null ? base - min : null }));
}

/** 같이 가는 사람에게 보내는 글 */
export function staysText(title: string, nights: number, rows: RankedStay[]): string {
  return [
    `${title} — 숙소 후보 (${nights}박)`,
    ...rows.map(({ option: o, total, perNight }, i) =>
      [
        `\n${i + 1}. ${o.name}`,
        `총 ${formatMoney(total, o.currency)} (1박 ${formatMoney(perNight, o.currency)})`,
        [o.area, o.walkMin != null ? `역 ${o.walkMin}분` : null, ...(o.has ?? [])].filter(Boolean).join(" · "),
        o.notes,
        o.link,
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ].join("\n");
}
