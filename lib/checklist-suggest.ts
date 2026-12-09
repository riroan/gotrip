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
  "Asia/Tokyo": ["쓰레기 분리배출 요일 확인", "트래블카드(엔화 충전)", "동네 슈퍼·드럭스토어 위치"],
};

export function suggestedChecklist(timezone: string, days: number): string[] {
  const list = [...BASE, ...(BY_TIMEZONE[timezone] ?? []), ...(days >= 14 ? [...LONG_STAY, ...(LONG_STAY_BY_TIMEZONE[timezone] ?? [])] : [])];
  return [...new Set(list)];
}

// '살 것' 목록 추천 — 현지 드럭스토어·편의점·기념품에서 많이 사는 것 (상품명보다 종류 위주)
const BUY_BY_TIMEZONE: Record<string, string[]> = {
  "Asia/Tokyo": ["휴족시간", "동전파스", "안약", "곤약젤리", "킷캣 지역 한정", "녹차·말차 과자", "컵라면", "양말·이너웨어(유니클로)", "세제·생필품"],
  "Asia/Taipei": ["펑리수", "누가 크래커", "우롱차", "망고 젤리", "생필품"],
  "Asia/Bangkok": ["말린 망고", "야돔", "코코넛 오일", "타이 커리 페이스트", "생필품"],
  "Asia/Ho_Chi_Minh": ["커피 원두·G7", "말린 과일", "라탄 가방", "생필품"],
};
const BUY_DEFAULT = ["기념품", "간식", "생필품"];

export function suggestedBuyList(timezone: string): string[] {
  return BUY_BY_TIMEZONE[timezone] ?? BUY_DEFAULT;
}
