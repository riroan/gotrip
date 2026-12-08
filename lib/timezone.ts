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
