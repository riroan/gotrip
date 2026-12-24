// 체크리스트 추천 칩 — 기본 + 여행지(나라) + 긴 체류.
// 칩 키워드(· 로 구분) 중 하나라도 들어간 항목이 이미 있으면 숨김 (checklist-tab).
const BASE = ["여권", "충전기·보조배터리", "eSIM·유심", "환전·카드", "멀티 어댑터", "상비약", "여행자 보험"];

const BY_TIMEZONE: Record<string, string[]> = {
  "Asia/Tokyo": ["Visit Japan Web 등록", "엔화 현금", "교통카드·Suica·ICOCA", "110V 돼지코"],
  "Asia/Taipei": ["대만 입국신고서", "이지카드·EasyCard", "대만달러 현금"],
  "Asia/Bangkok": ["태국 입국신고(TDAC)", "바트 현금", "모기기피제"],
  "Asia/Ho_Chi_Minh": ["베트남 전자비자", "동 현금", "모기기피제"],
};

// 2주 이상: 한 달 살기 등
const LONG_STAY = ["장기 요금제 유심", "세탁 세제·세탁망", "상비약 넉넉히", "카드 해외결제 한도", "장기 여행자 보험", "숙소 체크인 안내 저장"];

// 2주 이상 + 그 나라: 현지에서 '사는' 사람 입장의 준비물
const LONG_STAY_BY_TIMEZONE: Record<string, string[]> = {
  "Asia/Tokyo": ["쓰레기 분리배출 요일 확인", "트래블카드(엔화 충전)", "동네 슈퍼·드럭스토어 위치", "실내 슬리퍼", "작은 장바구니·에코백", "동전 지갑(현금 가게 많음)", "손수건(화장실에 핸드타월 없음)"],
  "Asia/Taipei": ["트래블카드(대만달러)", "제습·빨래 건조 대책", "동네 전통시장·까르푸 위치"],
  "Asia/Bangkok": ["트래블카드(바트)", "그랩(Grab) 앱 가입", "얇은 긴소매(냉방·사원)"],
  "Asia/Ho_Chi_Minh": ["트래블카드(동)", "그랩(Grab) 앱 가입", "마스크(오토바이 매연)"],
};

// 여행하는 달에 맞춘 것 (일본·대만 — 사계절). 키는 월 1–12.
const SEASONAL: Record<string, Record<number, string[]>> = {
  "Asia/Tokyo": {
    1: ["히트텍·내복", "핫팩(카이로)", "보습 크림·립밤"],
    2: ["히트텍·내복", "핫팩(카이로)", "보습 크림·립밤"],
    3: ["얇은 겉옷(일교차)", "꽃가루 마스크", "안약·비염약(꽃가루)", "작은 돗자리(꽃놀이)", "접는 우산(3월 하순 봄장마)"],
    4: ["얇은 겉옷(일교차)", "꽃가루 마스크", "안약·비염약(꽃가루)", "작은 돗자리(꽃놀이)"],
    6: ["접는 우산·레인코트", "실내 건조용 빨래 세제"],
    7: ["접는 우산", "휴대용 선풍기", "쿨링 시트·데오드란트", "선크림"],
    8: ["휴대용 선풍기", "쿨링 시트·데오드란트", "선크림", "이온음료 가루"],
    9: ["접는 우산(태풍)", "선크림"],
    11: ["경량 패딩"],
    12: ["히트텍·내복", "핫팩(카이로)", "경량 패딩"],
  },
  "Asia/Taipei": {
    1: ["경량 패딩(습한 추위)", "접는 우산"],
    2: ["경량 패딩(습한 추위)", "접는 우산"],
    5: ["접는 우산(매우)"],
    6: ["접는 우산(매우)", "선크림"],
    7: ["선크림", "휴대용 선풍기", "접는 우산(태풍)"],
    8: ["선크림", "휴대용 선풍기", "접는 우산(태풍)"],
    9: ["접는 우산(태풍)"],
    12: ["얇은 패딩"],
  },
};

export type SuggestGroup = { label: string; items: string[] };

/** 묶음별 추천 — 한 달 살기는 서른 개 가까이라 한 덩어리로는 고르기 힘듦. months: 여행이 걸친 달들 (없으면 계절 묶음 없이) */
export function suggestedChecklistGroups(timezone: string, days: number, months: number[] = []): SuggestGroup[] {
  const seen = new Set<string>();
  const uniq = (xs: string[]) => xs.filter((x) => !seen.has(x) && !!seen.add(x));
  return [
    { label: "꼭 챙길 것", items: uniq(BASE) },
    { label: "현지에서 필요한 것", items: uniq(BY_TIMEZONE[timezone] ?? []) },
    { label: `${months.join("·")}월 날씨`, items: uniq(months.flatMap((m) => SEASONAL[timezone]?.[m] ?? [])) },
    { label: "오래 지낼 때", items: uniq(days >= 14 ? [...LONG_STAY, ...(LONG_STAY_BY_TIMEZONE[timezone] ?? [])] : []) },
  ].filter((g) => g.items.length > 0);
}

export function suggestedChecklist(timezone: string, days: number, months: number[] = []): string[] {
  return suggestedChecklistGroups(timezone, days, months).flatMap((g) => g.items);
}

// '살 것' 목록 추천 — 현지 드럭스토어·편의점·기념품에서 많이 사는 것 (상품명보다 종류 위주)
const BUY_BY_TIMEZONE: Record<string, string[]> = {
  "Asia/Tokyo": ["휴족시간", "동전파스", "안약", "후리카케", "킷캣 지역 한정", "녹차·말차 과자", "컵라면", "양말·이너웨어(유니클로)", "세제·생필품"],
  "Asia/Taipei": ["펑리수", "누가 크래커", "우롱차", "망고 젤리", "생필품"],
  "Asia/Bangkok": ["말린 망고", "야돔", "코코넛 오일", "타이 커리 페이스트", "생필품"],
  "Asia/Ho_Chi_Minh": ["커피 원두·G7", "말린 과일", "라탄 가방", "생필품"],
};
const BUY_DEFAULT = ["기념품", "간식", "생필품"];

export function suggestedBuyList(timezone: string, months: number[] = []): string[] {
  const list = BUY_BY_TIMEZONE[timezone] ?? BUY_DEFAULT;
  // 2월 말–4월 초 편의점·과자 코너가 벚꽃(사쿠라) 한정 맛·패키지로 바뀜
  if (timezone === "Asia/Tokyo" && months.some((m) => m === 3 || m === 4)) return ["벚꽃 한정(사쿠라) 과자·음료", ...list];
  return list;
}
