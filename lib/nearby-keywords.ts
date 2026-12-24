// 장소 추가의 '근처에서 찾기' 칩 — 가게 이름 대신 종류로 찾을 때 자주 쓰는 말.
const NEARBY_DEFAULT = ["카페", "맛집", "편의점", "슈퍼마켓", "약국", "빨래방"];
const NEARBY_BY_TIMEZONE: Record<string, string[]> = {
  // 한 달 살기에서 실제로 찾게 되는 생활 시설까지 (우체국·대중목욕탕·코인로커·병원)
  "Asia/Tokyo": ["라멘", "스시", "야키니쿠", "돈카츠", "우동", "규동", "이자카야", "카페", "편의점", "드럭스토어", "슈퍼", "코인세탁", "100엔샵", "ATM", "온천", "목욕탕", "우체국", "코인로커", "내과", "이발소"],
  "Asia/Taipei": ["우육면", "버블티", "야시장", "딤섬", "카페", "편의점", "까르푸", "약국", "빨래방", "우체국", "병원"],
  "Asia/Bangkok": ["팟타이", "쏨땀", "마사지", "카페", "세븐일레븐", "약국", "야시장", "빨래방", "병원", "환전소"],
  "Asia/Ho_Chi_Minh": ["쌀국수", "반미", "카페", "마사지", "편의점", "약국", "빨래방", "병원", "환전소"],
};

export function nearbyKeywordsFor(timezone: string): string[] {
  return NEARBY_BY_TIMEZONE[timezone] ?? NEARBY_DEFAULT;
}
