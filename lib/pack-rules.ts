// 짐 규정 한 줄 — 공항에서 뺏기거나 부치는 짐에서 다시 꺼내야 하는 것들만. 준비물 항목 이름에 든 낱말로 찾음.
// 항공사·나라마다 조금씩 다르고 바뀌어서, 오래 그대로인 큰 규칙만 적음.
type Rule = { keys: RegExp; text: string; /** 이 시간대(나라)로 갈 때만 */ tz?: string };

const JAPAN = "Asia/Tokyo";
const RULES: Rule[] = [
  { keys: /보조\s?배터리|배터리\s?팩/, text: "부치면 안 돼 — 두 개까지만 지니고 타, 기내에선 충전도 안 돼" },
  { keys: /선풍기|손풍기|전자담배/, text: "배터리가 있어 — 부치지 말고 들고 타" },
  { keys: /선크림|선스틱|샴푸|린스|로션|스킨|토너|화장품|치약|향수|세안|클렌징|렌즈\s?(액|세척)/, text: "들고 타려면 100ml 이하로, 지퍼백에" },
  { keys: /가위|주머니칼|맥가이버|커터|과도|식칼/, text: "들고 못 타 — 부치는 짐에" },
  { keys: /부탄|버너|라이터\s?기름/, text: "부치지도 들고 타지도 못해 — 현지에서 사" },
  { keys: /육포|햄|소시지|스팸|만두|순대|족발/, text: "고기 든 식품은 통조림도 일본에 못 가져가", tz: JAPAN },
  { keys: /라면/, text: "고기 건더기가 들었으면 일본에 못 가져가", tz: JAPAN },
  { keys: /과일|채소|야채|씨앗/, text: "생과일·채소는 검역 때문에 일본에 못 가져가", tz: JAPAN },
  { keys: /감기약|상비약|비염약|처방약|먹는\s?약/, text: "센 코감기약(슈도에페드린)은 일본 반입 금지", tz: JAPAN },
  { keys: /소주|위스키|와인|(^|\s)술($|\s)/, text: "일본은 한 사람 세 병까지 면세", tz: JAPAN },
  { keys: /드라이어|드라이기|고데기|전기장판|밥솥/, text: "일본은 100V — 프리볼트인지 확인", tz: JAPAN },
  { keys: /여권/, text: "만료일이 돌아오는 날보다 뒤인지" },
  { keys: /e\s?sim|이심/i, text: "집 와이파이로 미리 설치해 둬" },
];

/** 준비물 이름에 걸리는 규정 하나 (없으면 null) */
export function packRule(text: string, timezone: string): string | null {
  return RULES.find((r) => (!r.tz || r.tz === timezone) && r.keys.test(text))?.text ?? null;
}

// 일본에서 사서 한국으로 가져올 때 걸리는 것 — 살 것 목록에 붙임. 장보기로 사서 여기서
// 먹을 고기·과일까지 적으면 시끄러워서 선물로 들고 갈 만한 것만. 약은 이름이 아니라 성분으로 갈려서 '일부' 로 적음.
const BRING_HOME: Rule[] = [
  { keys: /이브|(^|[^a-z])eve([^a-z]|$)|진통제|두통약/i, text: "이브(EVE) 진통제는 대부분 한국에 못 가져가 — 성분 때문에 압수돼" },
  { keys: /파브론|루루|감기약|기침약|코감기/, text: "파브론·루루 감기약은 성분에 따라 한국 반입 금지 — 여기서 먹을 만큼만" },
  { keys: /육포|소시지|스팸|햄(?!버)/, text: "고기 든 식품은 한국에 못 가져가 — 여기서 먹기" },
  { keys: /카레|라면|라멘|컵누들/, text: "고기·소기름이 든 건 한국 검역에 걸려 — 뒷면 성분 확인" },
  { keys: /곤약\s?젤리/, text: "곤약젤리는 한국 반입 금지 — 여기서 먹기" },
  { keys: /위스키|사케|정종|소주|와인|매실주|(^|\s)술($|\s)/, text: "한국은 한 사람 2리터·400달러까지 면세" },
];

/** 살 것 이름에 걸리는 한국 반입 규정 하나 — 일본 여행에서만 (없으면 null) */
export function bringHomeRule(text: string, timezone: string): string | null {
  return timezone === JAPAN ? (BRING_HOME.find((r) => r.keys.test(text))?.text ?? null) : null;
}
