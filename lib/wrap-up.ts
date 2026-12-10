// 떠나기 전 할 일 — 1주 넘는 여행의 마지막 사흘 Today 에. 나라별로 조금씩 다름.
// 면세 환급은 TaxRefundReminder, 남은 엔화는 지출 카드가 따로 안내하므로 여기선 빼거나 짧게.
export type WrapUpItem = { id: string; text: string; hint?: string };

const COMMON: WrapUpItem[] = [
  { id: "fridge", text: "냉장고·남은 식재료 정리", hint: "마지막 날 아침까지 먹을 것만" },
  { id: "checkin", text: "귀국편 온라인 체크인 · 공항 가는 길 확인", hint: "보통 출발 24시간 전부터" },
  { id: "chargers", text: "충전기·어댑터·빨래 건조대에 걸린 옷 챙기기" },
];

const BY_TIMEZONE: Record<string, WrapUpItem[]> = {
  "Asia/Tokyo": [
    { id: "luggage", text: "큰 짐은 택배로 공항에 (空港宅配)", hint: "보통 출발 2일 전까지 편의점·숙소 프런트에서 접수" },
    { id: "garbage", text: "남은 쓰레기 — 마지막 수거일 확인", hint: "못 버리면 집주인에게 어떻게 할지 물어보기" },
    { id: "ic", text: "IC카드 잔액·동전 털기", hint: "편의점 결제로 0엔 맞추기 — 동전은 한국에서 못 바꿔" },
  ],
  "Asia/Taipei": [
    { id: "garbage", text: "남은 쓰레기 — 쓰레기차 시간·분리 확인" },
    { id: "ic", text: "이지카드 잔액·대만달러 동전 쓰기" },
  ],
  "Asia/Bangkok": [{ id: "cash", text: "남은 바트 쓰기 · 공항 환전은 최소로" }],
  "Asia/Ho_Chi_Minh": [{ id: "cash", text: "남은 동(VND) 쓰기 — 한국에서 다시 바꾸기 어려움" }],
};

export function wrapUpItems(timezone: string): WrapUpItem[] {
  return [...(BY_TIMEZONE[timezone] ?? []), ...COMMON];
}
