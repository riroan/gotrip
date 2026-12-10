// 가이드가 있는 여행지(시간대) → 나라 이름. 진입 버튼은 이것만 보고 그려서, 회화·정보 콘텐츠
// (lib/local-guide)는 시트를 열 때만 불러옴. local-guide.ts 에 나라를 추가하면 여기도 (테스트가 확인).
export const GUIDE_COUNTRY: Record<string, string> = {
  "Asia/Tokyo": "일본",
  "Asia/Taipei": "대만",
  "Asia/Bangkok": "태국",
  "Asia/Ho_Chi_Minh": "베트남",
};
