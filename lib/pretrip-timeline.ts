// 출발 전 준비 타임라인 — "언제 뭘 해야 하지"를 D-n 기준으로. 체크리스트에서 끝낸 건 완료로 표시.
export type PrepStep = { before: number; text: string; keywords: string[]; /** 예약 탭에 이 종류가 있으면 완료 */ byBooking?: "flight" | "stay" };
export type PrepStatus = "done" | "now" | "later";

const BASE: PrepStep[] = [
  // 따로 — 숙소만 예약해도 항공권까지 끝난 걸로 보이면 안 됨
  { before: 60, text: "항공권 예약", keywords: ["항공"], byBooking: "flight" },
  { before: 60, text: "숙소 예약", keywords: ["숙소 예약"], byBooking: "stay" },
  { before: 75, text: "여권 만료일 확인 — 얼마 안 남았으면 재발급부터", keywords: ["여권 만료", "만료일", "여권 재발급", "여권 갱신"] },
  { before: 30, text: "여행자 보험 가입", keywords: ["보험"] },
  { before: 21, text: "eSIM·유심 준비", keywords: ["esim", "이심", "유심"] },
  { before: 7, text: "환전·트래블카드 충전, 카드 해외결제 확인", keywords: ["환전", "트래블카드", "해외결제"] },
  { before: 3, text: "숙소 체크인 방법·주소 저장", keywords: ["체크인"] },
  { before: 1, text: "짐 싸기 — 여권·충전기·상비약", keywords: ["짐 싸", "짐싸", "짐 챙", "짐챙"] },
];

const BY_TIMEZONE: Record<string, PrepStep[]> = {
  "Asia/Tokyo": [
    { before: 40, text: "예약제 명소(지브리 미술관·팀랩·전망대 등) 판매 시작일 확인 — 지브리는 전달 10일", keywords: ["지브리", "팀랩", "예약제"] },
    { before: 14, text: "Visit Japan Web 등록 (입국심사·세관 QR)", keywords: ["visit japan"] },
  ],
  "Asia/Taipei": [{ before: 14, text: "대만 온라인 입국신고서 작성", keywords: ["입국신고"] }],
  "Asia/Bangkok": [{ before: 3, text: "태국 디지털 입국신고(TDAC) 작성", keywords: ["tdac", "입국신고"] }],
  "Asia/Ho_Chi_Minh": [{ before: 21, text: "베트남 전자비자 신청 (무비자 기간 넘으면)", keywords: ["비자"] }],
};

// 2주 이상 체류
const LONG: PrepStep[] = [
  { before: 45, text: "장기 숙소 계약 — 관리비·청소비·체크아웃 규칙 확인", keywords: ["숙소 계약", "관리비"], byBooking: "stay" },
  { before: 5, text: "집 비울 준비 — 냉장고·정기배송·우편물·가스 잠그기", keywords: ["집 비울", "정기배송"] },
  { before: 30, text: "통신 요금제·카드 한도를 한 달 기준으로", keywords: ["요금제", "한도"] },
];

const LONG_BY_TIMEZONE: Record<string, PrepStep[]> = {
  // 처방약은 1개월분까지 서류 없이. 슈도에페드린이 많은 코감기약·각성제 성분은 처방이 있어도 안 됨
  "Asia/Tokyo": [{ before: 20, text: "먹는 약 한 달 치 처방받기 — 일본은 처방약 1개월분까지, 센 코감기약은 반입 금지", keywords: ["처방", "먹는 약"] }],
};

/** 출발 전에 돈을 낸 것도 끝낸 일로 — 경비에 항공권을 적었으면 '항공권 예약'을 또 재촉하지 않게 */
export function paidSteps(expenses: { memo: string | null; category: string | null; spentOn: string | Date }[], startDate: string): { text: string; done: boolean }[] {
  const start = Date.parse(startDate);
  return expenses.flatMap((e) =>
    new Date(e.spentOn).getTime() < start ? [{ text: e.category === "stay" ? "숙소 예약" : (e.memo ?? ""), done: true }] : [],
  );
}

/** 그 일을 할 날 (YYYY-MM-DD) — 출발일에서 거꾸로 */
export function stepDate(startDate: string, step: PrepStep): string {
  return new Date(Date.parse(`${startDate.slice(0, 10)}T00:00:00Z`) - step.before * 86_400_000).toISOString().slice(0, 10);
}

// 여행 달에 따라 — 일본 봄(3·4월 벚꽃 성수기, 2–4월 꽃가루)
function seasonal(timezone: string, months: number[]): PrepStep[] {
  if (timezone !== "Asia/Tokyo") return [];
  const out: PrepStep[] = [];
  if (months.some((m) => m === 3 || m === 4))
    out.push({ before: 60, text: "벚꽃 성수기 — 3월 말·4월 초 숙소·인기 식당은 일찍 마감, 꽃구경 명소 정리", keywords: ["벚꽃"] });
  if (months.some((m) => m >= 2 && m <= 4))
    out.push({ before: 14, text: "꽃가루 대비 — 마스크·안약·비염약 (삼나무 꽃가루 철)", keywords: ["꽃가루"] });
  return out;
}

export function prepTimeline(
  timezone: string,
  tripDays: number,
  daysUntil: number,
  checklist: { text: string; done: boolean; category?: string | null }[],
  bookedKinds: string[] = [],
  months: number[] = [],
  extra: PrepStep[] = [],
): { step: PrepStep; status: PrepStatus }[] {
  const steps = [...BASE, ...(BY_TIMEZONE[timezone] ?? []), ...(tripDays >= 14 ? [...LONG, ...(LONG_BY_TIMEZONE[timezone] ?? [])] : []), ...seasonal(timezone, months), ...extra].sort(
    (a, b) => b.before - a.before,
  );
  const done = checklist.filter((c) => c.done && c.category !== "buy").map((c) => c.text.toLowerCase());
  return steps.map((step) => {
    const isDone =
      (!!step.byBooking && bookedKinds.includes(step.byBooking)) || step.keywords.some((k) => done.some((t) => t.includes(k.toLowerCase())));
    const status: PrepStatus = isDone ? "done" : daysUntil <= step.before ? "now" : "later";
    return { step, status };
  });
}

/** 접어 둔 '다음 할 일' 순서 — 2주 안으로 들어오면 출발에 가까운 일부터 (전날 밤에 짐 싸기가 여권 만료일·전시 예매에 밀려 안 보이던 것) */
export function nextSteps<S extends { step: PrepStep; status: PrepStatus }>(steps: S[], daysUntil: number): S[] {
  const now = steps.filter((s) => s.status === "now");
  const later = steps.filter((s) => s.status === "later");
  return [...(daysUntil <= 14 ? now.sort((a, b) => a.step.before - b.step.before) : now), ...later];
}
