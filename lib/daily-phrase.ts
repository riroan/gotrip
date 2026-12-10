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

const BY_TIMEZONE: Record<string, DailyPhrase[]> = { "Asia/Tokyo": JA };

/** dayIdx: 여행 Day (0부터). 여행 중이 아니면 null */
export function dailyPhrase(timezone: string, dayIdx: number): DailyPhrase | null {
  const list = BY_TIMEZONE[timezone];
  if (!list || dayIdx < 0) return null;
  return list[dayIdx % list.length];
}
