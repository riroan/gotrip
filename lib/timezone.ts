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

// 시간대 → [헤더에 보일 이름, Google 검색 지역 코드]. 시간대 이름의 도시("Tokyo")를 그대로 보여 주면
// 오사카 여행도 "Tokyo" 로 보여서, 나라·권역 이름으로.
export const TZ_REGION: Record<string, [string, string]> = {
  "Asia/Seoul": ["한국", "kr"],
  "Asia/Tokyo": ["일본", "jp"],
  "Asia/Taipei": ["대만", "tw"],
  "Asia/Shanghai": ["중국", "cn"],
  "Asia/Hong_Kong": ["홍콩", "hk"],
  "Asia/Ho_Chi_Minh": ["베트남", "vn"],
  "Asia/Bangkok": ["태국", "th"],
  "Asia/Singapore": ["싱가포르", "sg"],
  "Asia/Manila": ["필리핀", "ph"],
  "Asia/Makassar": ["발리", "id"],
  "Pacific/Guam": ["괌", "gu"],
  "Pacific/Saipan": ["사이판", "mp"],
  "Pacific/Honolulu": ["하와이", "us"],
  "Europe/London": ["영국", "uk"],
  "Europe/Paris": ["유럽", "fr"],
  "America/New_York": ["미국 동부", "us"],
  "America/Los_Angeles": ["미국 서부", "us"],
  "Australia/Sydney": ["호주", "au"],
};

// 여행 제목으로 시간대 추측 — "도쿄 한 달 살기" → Asia/Tokyo. 새 여행 폼에서 사용자가 직접
// 고르기 전까지만 적용. 못 찾으면 null.
const TZ_KEYWORDS: ReadonlyArray<[RegExp, string]> = [
  [/일본|도쿄|오사카|교토|후쿠오카|삿포로|홋카이도|오키나와|나고야|고베|요코하마|가나자와|하코네|간사이|칸사이|간토|규슈|큐슈|시코쿠|히로시마|오카야마|돗토리|구마모토|나가사키|가고시마|유후인|벳푸|센다이|니가타|마쓰야마|다카마쓰|tokyo|osaka|kyoto|kansai|kyushu|fukuoka|sapporo|okinawa|hiroshima|japan/i, "Asia/Tokyo"],
  [/대만|타이베이|타이페이|가오슝|타이중|taipei|taiwan/i, "Asia/Taipei"],
  [/태국|방콕|치앙마이|푸켓|파타야|bangkok|thailand/i, "Asia/Bangkok"],
  [/베트남|다낭|호치민|하노이|나트랑|냐짱|푸꾸옥|호이안|vietnam|danang|hanoi/i, "Asia/Ho_Chi_Minh"],
  [/싱가포르|singapore/i, "Asia/Singapore"],
  [/필리핀|세부|보라카이|마닐라|cebu|manila/i, "Asia/Manila"],
  [/발리|bali/i, "Asia/Makassar"],
  [/홍콩|hong ?kong/i, "Asia/Hong_Kong"],
  [/중국|상하이|베이징|칭다오|shanghai|beijing/i, "Asia/Shanghai"],
  [/괌|guam/i, "Pacific/Guam"],
  [/사이판|saipan/i, "Pacific/Saipan"],
  [/하와이|호놀룰루|hawaii|honolulu/i, "Pacific/Honolulu"],
  [/런던|영국|london/i, "Europe/London"],
  [/파리|프랑스|로마|이탈리아|베를린|독일|바르셀로나|마드리드|스페인|프라하|비엔나|암스테르담|스위스|취리히|paris|rome|berlin|barcelona|madrid|prague/i, "Europe/Paris"],
  [/뉴욕|new york|nyc/i, "America/New_York"],
  [/\bLA\b|로스앤젤레스|샌프란시스코|라스베이거스|[Ll]os [Aa]ngeles|[Ss]an [Ff]rancisco/, "America/Los_Angeles"],
  [/시드니|멜버른|sydney|melbourne/i, "Australia/Sydney"],
  [/제주|부산|서울|강릉|경주|여수|속초/, "Asia/Seoul"],
];

export function guessTimeZone(title: string): string | null {
  for (const [re, tz] of TZ_KEYWORDS) if (re.test(title)) return tz;
  return null;
}

/** 여행 이름에 든 기간 → 박 수 ("오사카 한 달 살기" → 29, "교토 3박 4일" → 3). 없으면 null */
export function guessNights(title: string): number | null {
  const n = title.match(/(\d{1,2})\s*박/);
  if (n) return Number(n[1]) || null;
  if (/한\s*달/.test(title)) return 29;
  if (/보름/.test(title)) return 14;
  const w = title.match(/(\d|이|삼|두|세)\s*주(?:일|간|\s|$|살)/);
  if (w) return ({ 이: 2, 두: 2, 삼: 3, 세: 3 }[w[1]] ?? Number(w[1])) * 7 - 1;
  if (/일주일|한\s*주/.test(title)) return 6;
  return null;
}
