// 출발 전 준비 타임라인 — "언제 뭘 해야 하지"를 D-n 기준으로. 체크리스트에서 끝낸 건 완료로 표시.
export type PrepStep = { before: number; text: string; keywords: string[]; /** 예약 탭에 항공·숙소가 있으면 완료 */ byBooking?: boolean };
export type PrepStatus = "done" | "now" | "later";

const BASE: PrepStep[] = [
  { before: 60, text: "항공권·숙소 예약", keywords: ["항공", "숙소 예약"], byBooking: true },
  { before: 30, text: "여행자 보험 가입", keywords: ["보험"] },
  { before: 21, text: "eSIM·유심 준비", keywords: ["esim", "유심"] },
  { before: 7, text: "환전·트래블카드 충전, 카드 해외결제 확인", keywords: ["환전", "트래블카드", "해외결제"] },
  { before: 3, text: "숙소 체크인 방법·주소 저장", keywords: ["체크인"] },
  { before: 1, text: "짐 싸기 — 여권·충전기·상비약", keywords: ["짐"] },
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
  { before: 45, text: "장기 숙소 계약 — 관리비·청소비·체크아웃 규칙 확인", keywords: ["숙소 계약", "관리비"] },
  { before: 30, text: "통신 요금제·카드 한도를 한 달 기준으로", keywords: ["요금제", "한도"] },
];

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
  checklist: { text: string; done: boolean }[],
  hasFlightOrStay = false,
  months: number[] = [],
): { step: PrepStep; status: PrepStatus }[] {
  const steps = [...BASE, ...(BY_TIMEZONE[timezone] ?? []), ...(tripDays >= 14 ? LONG : []), ...seasonal(timezone, months)].sort(
    (a, b) => b.before - a.before,
  );
  const done = checklist.filter((c) => c.done).map((c) => c.text.toLowerCase());
  return steps.map((step) => {
    const isDone =
      (step.byBooking && hasFlightOrStay) || step.keywords.some((k) => done.some((t) => t.includes(k.toLowerCase())));
    const status: PrepStatus = isDone ? "done" : daysUntil <= step.before ? "now" : "later";
    return { step, status };
  });
}
