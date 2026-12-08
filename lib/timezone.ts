// IANA 시간대 문자열 검증. 오타("Asia/Tokio")가 저장되면 Today 판정·여행 상태·현지 시각이
// 모두 조용히 깨지므로 입력 단계에서 막음.
export function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// 자주 가는 여행지 → 시간대 (같은 시간대 도시는 묶음 라벨)
export const TZ_CITY_CHIPS: ReadonlyArray<[string, string]> = [
  ["한국", "Asia/Seoul"],
  ["일본", "Asia/Tokyo"],
  ["대만", "Asia/Taipei"],
  ["중국", "Asia/Shanghai"],
  ["베트남", "Asia/Ho_Chi_Minh"],
  ["태국", "Asia/Bangkok"],
  ["싱가포르", "Asia/Singapore"],
  ["런던", "Europe/London"],
  ["파리·로마·베를린", "Europe/Paris"],
  ["뉴욕", "America/New_York"],
  ["LA", "America/Los_Angeles"],
  ["시드니", "Australia/Sydney"],
];
