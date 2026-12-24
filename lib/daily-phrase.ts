// Today 의 '오늘의 한마디' — 여행 Day 마다 하나씩 (한 달이면 30개). 가이드 본문(local-guide.ts)은
// 시트를 열 때만 불러오므로, 매일 보이는 이 짧은 목록은 따로 둬 첫 화면 용량을 늘리지 않음.
export type DailyPhrase = { local: string; reading: string; ko: string };

const JA: DailyPhrase[] = [
  { local: "すみません", reading: "스미마센", ko: "저기요 · 실례합니다" },
  { local: "ありがとうございます", reading: "아리가토 고자이마스", ko: "감사합니다" },
  { local: "これください", reading: "코레 쿠다사이", ko: "이거 주세요" },
  { local: "いくらですか？", reading: "이쿠라데스카", ko: "얼마예요?" },
  { local: "お会計お願いします", reading: "오카이케 오네가이시마스", ko: "계산할게요" },
  { local: "カードで払えますか？", reading: "카도데 하라에마스카", ko: "카드 돼요?" },
  { local: "袋はいりません", reading: "후쿠로와 이리마센", ko: "봉투 필요 없어요" },
  { local: "温めてください", reading: "아타타메테 쿠다사이", ko: "데워 주세요" },
  { local: "トイレはどこですか？", reading: "토이레와 도코데스카", ko: "화장실 어디예요?" },
  { local: "おすすめは何ですか？", reading: "오스스메와 난데스카", ko: "추천 메뉴가 뭐예요?" },
  { local: "二人です", reading: "후타리데스", ko: "두 명이에요" },
  { local: "持ち帰りで", reading: "모치카에리데", ko: "포장이요" },
  { local: "店内で", reading: "텐나이데", ko: "먹고 갈게요" },
  { local: "大丈夫です", reading: "다이죠부데스", ko: "괜찮아요 (됐어요)" },
  { local: "ちょっと待ってください", reading: "춋토 맛테 쿠다사이", ko: "잠깐만요" },
  { local: "もう一度お願いします", reading: "모 이치도 오네가이시마스", ko: "한 번 더 말해 주세요" },
  { local: "ゆっくり話してください", reading: "윳쿠리 하나시테 쿠다사이", ko: "천천히 말해 주세요" },
  { local: "駅はどこですか？", reading: "에키와 도코데스카", ko: "역이 어디예요?" },
  { local: "この電車は大阪に行きますか？", reading: "코노 덴샤와 오사카니 이키마스카", ko: "이 전철 오사카 가요?" },
  { local: "写真を撮ってもいいですか？", reading: "샤신오 톳테모 이이데스카", ko: "사진 찍어도 돼요?" },
  { local: "予約しています", reading: "요야쿠시테 이마스", ko: "예약했어요" },
  { local: "辛くしないでください", reading: "카라쿠 시나이데 쿠다사이", ko: "안 맵게 해 주세요" },
  { local: "アレルギーがあります", reading: "아레루기가 아리마스", ko: "알레르기가 있어요" },
  { local: "これは何ですか？", reading: "코레와 난데스카", ko: "이건 뭐예요?" },
  { local: "試着してもいいですか？", reading: "시차쿠시테모 이이데스카", ko: "입어 봐도 돼요?" },
  { local: "免税できますか？", reading: "멘제 데키마스카", ko: "면세 돼요?" },
  { local: "おはようございます", reading: "오하요 고자이마스", ko: "안녕하세요 (아침)" },
  { local: "こんばんは", reading: "콘방와", ko: "안녕하세요 (저녁)" },
  { local: "ごちそうさまでした", reading: "고치소사마데시타", ko: "잘 먹었습니다" },
  { local: "お疲れ様です", reading: "오츠카레사마데스", ko: "수고하셨어요" },
];

const ZH_TW: DailyPhrase[] = [
  { local: "你好", reading: "니하오", ko: "안녕하세요" },
  { local: "謝謝", reading: "씨에시에", ko: "감사합니다" },
  { local: "不好意思", reading: "뿌하오이쓰", ko: "저기요 · 실례합니다" },
  { local: "這個", reading: "쩌거", ko: "이거요 (가리키며)" },
  { local: "多少錢？", reading: "뚜어샤오 치엔", ko: "얼마예요?" },
  { local: "可以刷卡嗎？", reading: "커이 쑤아카 마", ko: "카드 돼요?" },
  { local: "不用袋子", reading: "부용 따이즈", ko: "봉투 필요 없어요" },
  { local: "內用", reading: "네이용", ko: "먹고 갈게요" },
  { local: "外帶", reading: "와이따이", ko: "포장이요" },
  { local: "少冰", reading: "샤오삥", ko: "얼음 조금 (음료)" },
  { local: "半糖", reading: "빤탕", ko: "당도 절반 (음료)" },
  { local: "不要辣", reading: "부야오 라", ko: "안 맵게" },
  { local: "廁所在哪裡？", reading: "처쑤어 짜이 나리", ko: "화장실 어디예요?" },
  { local: "買單", reading: "마이딴", ko: "계산할게요" },
  { local: "好吃", reading: "하오츠", ko: "맛있어요" },
];
const TH: DailyPhrase[] = [
  { local: "สวัสดีครับ/ค่ะ", reading: "싸왓디 크랍/카", ko: "안녕하세요 (남/여)" },
  { local: "ขอบคุณครับ/ค่ะ", reading: "컵쿤 크랍/카", ko: "감사합니다 (남/여)" },
  { local: "เท่าไหร่", reading: "타오라이", ko: "얼마예요?" },
  { local: "ไม่เผ็ด", reading: "마이 펫", ko: "안 맵게" },
  { local: "เผ็ดนิดหน่อย", reading: "펫 닛노이", ko: "조금만 맵게" },
  { local: "ไม่ใส่น้ำแข็ง", reading: "마이 싸이 남캥", ko: "얼음 빼 주세요" },
  { local: "เช็คบิล", reading: "첵빈", ko: "계산할게요" },
  { local: "ห้องน้ำอยู่ที่ไหน", reading: "홍남 유 티나이", ko: "화장실 어디예요?" },
  { local: "อร่อย", reading: "아로이", ko: "맛있어요" },
  { local: "ลดได้ไหม", reading: "롯 다이 마이", ko: "깎아 줄 수 있어요?" },
  { local: "ไม่เป็นไร", reading: "마이 뻰 라이", ko: "괜찮아요" },
  { local: "ไปที่นี่", reading: "빠이 티 니", ko: "(택시) 여기로 가 주세요" },
];
const VI: DailyPhrase[] = [
  { local: "Xin chào", reading: "신 짜오", ko: "안녕하세요" },
  { local: "Cảm ơn", reading: "깜 언", ko: "감사합니다" },
  { local: "Xin lỗi", reading: "신 로이", ko: "죄송합니다 · 실례합니다" },
  { local: "Cho tôi cái này", reading: "쪼 또이 까이 나이", ko: "이거 주세요" },
  { local: "Bao nhiêu tiền?", reading: "바오 니에우 띠엔", ko: "얼마예요?" },
  { local: "Không cay", reading: "콩 까이", ko: "안 맵게" },
  { local: "Không đá", reading: "콩 다", ko: "얼음 빼 주세요" },
  { local: "Tính tiền", reading: "띤 띠엔", ko: "계산해 주세요" },
  { local: "Nhà vệ sinh ở đâu?", reading: "냐 베 신 어 다우", ko: "화장실 어디예요?" },
  { local: "Ngon quá", reading: "응온 꽈", ko: "정말 맛있어요" },
  { local: "Bớt được không?", reading: "벗 드억 콩", ko: "깎아 줄 수 있어요?" },
  { local: "Không sao", reading: "콩 사오", ko: "괜찮아요" },
];

const BY_TIMEZONE: Record<string, DailyPhrase[]> = {
  "Asia/Tokyo": JA,
  "Asia/Taipei": ZH_TW,
  "Asia/Bangkok": TH,
  "Asia/Ho_Chi_Minh": VI,
};
const LANG: Record<string, string> = { "Asia/Tokyo": "ja", "Asia/Taipei": "zh-TW", "Asia/Bangkok": "th", "Asia/Ho_Chi_Minh": "vi" };

/** 화면 읽기·글꼴용 lang 속성 */
export function dailyPhraseLang(timezone: string): string | undefined {
  return LANG[timezone];
}

// 그날에만 쓰는 인사 — 순서대로 도는 목록보다 먼저 (일본은 연말·새해에 가게·이웃과 꼭 주고받음)
function seasonal(date: string): DailyPhrase | null {
  const md = date.slice(5);
  if (md >= "12-28") return { local: "よいお年を", reading: "요이 오토시오", ko: "새해 복 많이 받으세요 (해 바뀌기 전 헤어질 때)" };
  if (md <= "01-03") return { local: "あけましておめでとうございます", reading: "아케마시테 오메데토 고자이마스", ko: "새해 복 많이 받으세요 (1월 1일부터)" };
  return null;
}
const GREET: DailyPhrase[] = [
  { local: "おはようございます", reading: "오하요 고자이마스", ko: "안녕하세요 (아침)" },
  { local: "こんにちは", reading: "콘니치와", ko: "안녕하세요 (낮)" },
  { local: "こんばんは", reading: "콘방와", ko: "안녕하세요 (저녁)" },
];
const FAREWELL: DailyPhrase = { local: "お世話になりました", reading: "오세와니 나리마시타", ko: "그동안 신세 많았습니다 (숙소를 떠날 때)" };

/** dayIdx: 여행 Day (0부터). 여행 중이 아니면 null. date: 그날(YYYY-MM-DD), last: 여행 마지막 날, hour: 지금 몇 시 */
export function dailyPhrase(timezone: string, dayIdx: number, date?: string, last = false, hour?: number): DailyPhrase | null {
  const list = BY_TIMEZONE[timezone];
  if (!list || dayIdx < 0) return null;
  const special = timezone === "Asia/Tokyo" ? (last ? FAREWELL : date ? seasonal(date) : null) : null;
  const p = special ?? list[dayIdx % list.length];
  // 아침 인사 날 저녁엔 저녁 인사, 저녁 인사 날 낮엔 낮 인사로
  return hour != null && (p.local === GREET[0].local || p.local === GREET[2].local) ? GREET[hour >= 4 && hour < 11 ? 0 : hour >= 11 && hour < 18 ? 1 : 2] : p;
}
