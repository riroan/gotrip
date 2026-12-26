// 떠나기 전 할 일 — 1주 넘는 여행의 마지막 사흘 Today 에. 나라별로 조금씩 다름.
// 면세 환급은 TaxRefundReminder, 남은 엔화는 지출 카드가 따로 안내하므로 여기선 빼거나 짧게.
export type WrapUpItem = { id: string; text: string; hint?: string };

const COMMON: WrapUpItem[] = [
  { id: "fridge", text: "냉장고·남은 식재료 정리", hint: "마지막 날 아침까지 먹을 것만" },
  { id: "checkin", text: "귀국편 온라인 체크인 · 공항 가는 길 확인", hint: "보통 출발 24시간 전부터" },
  { id: "chargers", text: "충전기·어댑터·빨래 건조대에 걸린 옷 챙기기" },
  { id: "return", text: "빌린 것 돌려주기", hint: "숙소 열쇠·포켓 와이파이·자전거 — 공항 반납함 위치도" },
];

const BY_TIMEZONE: Record<string, WrapUpItem[]> = {
  "Asia/Tokyo": [
    { id: "luggage", text: "큰 짐은 택배로 공항에 (空港宅配)", hint: "보통 출발 2일 전까지 편의점·숙소 프런트에서 접수" },
    { id: "garbage", text: "남은 쓰레기 — 마지막 수거일 확인", hint: "못 버리면 집주인에게 어떻게 할지 물어보기" },
    { id: "korea", text: "한국에 못 가져가는 것 빼기", hint: "이브·일부 감기약, 고기 든 식품(육포·카레·컵라면), 곤약젤리, 생과일" },
    { id: "ic", text: "IC카드 잔액·동전 털기", hint: "편의점 결제로 0엔 맞추기 — 동전은 한국에서 못 바꿔" },
  ],
  "Asia/Taipei": [
    { id: "garbage", text: "남은 쓰레기 — 쓰레기차 시간·분리 확인" },
    { id: "ic", text: "이지카드 잔액·대만달러 동전 쓰기" },
  ],
  "Asia/Bangkok": [{ id: "cash", text: "남은 바트 쓰기 · 공항 환전은 최소로" }],
  "Asia/Ho_Chi_Minh": [{ id: "cash", text: "남은 동(VND) 쓰기 — 한국에서 다시 바꾸기 어려움" }],
};

// 떠나는 날엔 급한 것부터 — 체크인·짐·반납이 먼저
const LAST_DAY = ["checkin", "chargers", "return"];

export const DUTY_FREE_USD = 800;
/** 쇼핑으로 적은 돈이 한국 면세 한도에 가까울 때만 (6할부터). 환율을 모르면 안 띄움. 누구 것인지·이미 먹은 것인지는 모르니 단정하지 않음 */
export function dutyItem(shoppingKrw: number | null, usd: number | undefined): WrapUpItem | null {
  if (!shoppingKrw || !usd) return null;
  const spent = shoppingKrw / usd;
  if (spent < DUTY_FREE_USD * 0.6) return null;
  const about = `약 ${(Math.round(spent / 10) * 10).toLocaleString("en-US")}달러`;
  return {
    id: "duty",
    text: `쇼핑으로 적은 돈 ${about} — 한국 면세는 한 사람 ${DUTY_FREE_USD}달러`,
    hint: "넘으면 들어올 때 신고 — 관세 30%를 깎아 줘(최대 20만 원). 안 하고 걸리면 세금에 40%가 더 붙어",
  };
}

/** dLeft: 떠나는 날까지 남은 날 (0 = 오늘 출발). 이미 늦은 것(공항 택배는 이틀 전까지)은 뺌 */
export function wrapUpItems(timezone: string, dLeft = 2): WrapUpItem[] {
  const all = [...(BY_TIMEZONE[timezone] ?? []), ...COMMON].filter((i) => i.id !== "luggage" || dLeft >= 2);
  if (dLeft > 0) return all;
  return [...all.filter((i) => LAST_DAY.includes(i.id)), ...all.filter((i) => !LAST_DAY.includes(i.id))];
}

// 준비물에 직접 적은 것과 겹치면 기본 항목은 빼는 말 (숙소 체크인·한국 집 정리는 다른 일)
const SAME: Record<string, RegExp> = {
  checkin: /^(?!.*(?:숙소|호텔)).*체크 ?인/,
  ic: /(?:이코카|스이카|파스모|이지 ?카드|IC ?카드|icoca|suica|pasmo).*(?:환불|잔액|털|쓰기)/i,
  luggage: /공항.*택배 ?(?:보내|부치)|空港宅配/,
  garbage: /쓰레기.*(?:수거|버리|내놓|정리)/,
  fridge: /냉장고/,
};
/** 직접 적은 말과 같은 기본 항목의 id — 그걸 체크하면 기본 항목도 한 것으로 */
export const sameAs = (text: string): string[] => Object.keys(SAME).filter((id) => SAME[id].test(text));

/** 준비물 탭에 직접 적어 둔 안 끝난 일을 앞에 (살 것 제외) — 기본 항목과 같은 말이면 직접 적은 것만.
 *  예전에 끝낸 것(출국 때 온라인 체크인)은 겹침으로 안 봄 */
export function withOwnTodos(items: WrapUpItem[], list: { id: number; text: string; category: string | null; done: boolean }[]): (WrapUpItem & { own?: number })[] {
  const own = list.filter((c) => !c.done && c.category !== "buy" && c.text.trim());
  const same = new Set(own.flatMap((c) => sameAs(c.text)));
  const mine = own.map((c) => ({ id: `own${c.id}`, text: c.text, own: c.id }));
  // 출발 전에 못 챙긴 짐이 많이 남아 있어도 기본 항목이 밀려나지 않게 셋만 앞에
  return [...mine.slice(0, 3), ...items.filter((it) => !same.has(it.id)), ...mine.slice(3)];
}

// 도착 후 할 일 — 1주 넘는 여행의 첫 이틀. 동네에 '사는' 준비.
const ARRIVAL_COMMON: WrapUpItem[] = [
  { id: "sim", text: "eSIM·유심 켜고 데이터 확인", hint: "여행 eSIM 은 보통 그 회선의 데이터 로밍을 켜야 돼 — 한국 회선은 로밍 꺼 두기" },
  { id: "neighborhood", text: "숙소 근처 슈퍼·약국·코인세탁 저장", hint: "장소 추가 → '근처에서 찾기' 칩, 날짜 미정으로 모아 두기" },
  { id: "notes", text: "여행 메모에 와이파이·도어락·집주인 연락처", hint: "오프라인에서도 바로 꺼내 보게" },
];
const ARRIVAL_BY_TIMEZONE: Record<string, WrapUpItem[]> = {
  "Asia/Tokyo": [
    { id: "ic", text: "IC카드 준비 (아이폰 지갑 Suica·ICOCA)", hint: "역·편의점에서 충전" },
    { id: "garbage", text: "쓰레기 요일·분류 메모하기", hint: "여행 메모의 '쓰레기 — 타는 쓰레기: 월·목' 줄을 채우면 Today 가 전날 알려 줘" },
    { id: "safety", text: "'Safety tips' 앱 설치 — 지진·쓰나미 경보를 한국어로", hint: "일본정부관광국 무료 앱, 숙소 근처 대피소도 확인" },
  ],
  "Asia/Taipei": [
    { id: "ic", text: "이지카드 사서 충전 (편의점·MRT역)" },
    { id: "garbage", text: "쓰레기차 시간·장소 확인", hint: "대만은 정해진 시간에 오는 차에 직접 버려" },
  ],
  "Asia/Bangkok": [{ id: "grab", text: "그랩(Grab) 결제 수단 등록" }],
  "Asia/Ho_Chi_Minh": [{ id: "grab", text: "그랩(Grab) 결제 수단 등록" }],
};

/** has: 여행 메모에 이미 적어 둔 것 — 그건 할 일에서 뺌. 내리자마자 필요한 데이터가 맨 위 */
export function arrivalItems(timezone: string, has: { garbage?: boolean; wifi?: boolean } = {}): WrapUpItem[] {
  const [sim, ...rest] = ARRIVAL_COMMON;
  return [sim, ...(ARRIVAL_BY_TIMEZONE[timezone] ?? []), ...rest].filter((i) => !(i.id === "garbage" && has.garbage) && !(i.id === "notes" && has.wifi));
}
