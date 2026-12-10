// 현지 가이드 콘텐츠 — 여행지(시간대)별 회화와 생활 정보.
// 회화: 직원에게 화면을 크게 보여주거나(읽기는 한국어로), 기기 음성으로 들려주기 용.
// 정보는 바뀔 수 있는 것(제도·번호)만 짧게. 출처가 확실한 것만 넣음.

export type Phrase = { local: string; reading: string; ko: string };
export type PhraseGroup = { title: string; icon: GuideIcon; phrases: Phrase[] };
export type InfoItem = { title: string; body: string; tel?: { label: string; number: string }[] };
export type GuideIcon = "hand" | "food" | "shop" | "train" | "home" | "health" | "alert" | "info";

export type LocalGuide = {
  country: string;
  /** speechSynthesis 언어 태그 */
  lang: string;
  /** 현지 통화 (환율 계산기) */
  currency: string;
  groups: PhraseGroup[];
  info: InfoItem[];
};

// 해외 어디서나 — 외교부 영사콜센터 (24시간, 해외에서 거는 번호)
export const CONSULAR_CALL_CENTER: InfoItem = {
  title: "영사콜센터 (24시간·한국어)",
  body: "여권 분실·사건사고·긴급 상황 상담. 현지 대사관·영사관 연결도 해 줘.",
  tel: [{ label: "영사콜센터", number: "+82-2-3210-0404" }],
};

const JAPAN: LocalGuide = {
  country: "일본",
  lang: "ja-JP",
  currency: "JPY",
  groups: [
    {
      title: "기본",
      icon: "hand",
      phrases: [
        { local: "すみません", reading: "스미마센", ko: "저기요 · 실례합니다" },
        { local: "ありがとうございます", reading: "아리가토 고자이마스", ko: "감사합니다" },
        { local: "日本語は少しだけ話せます", reading: "니혼고와 스코시다케 하나세마스", ko: "일본어는 조금만 할 수 있어요" },
        { local: "韓国語のメニューはありますか？", reading: "칸코쿠고노 메뉴와 아리마스카", ko: "한국어 메뉴 있나요?" },
        { local: "もう一度お願いします", reading: "모 이치도 오네가이시마스", ko: "한 번 더 말해 주세요" },
      ],
    },
    {
      title: "식당·카페",
      icon: "food",
      phrases: [
        { local: "一人です", reading: "히토리데스", ko: "한 명이에요" },
        { local: "二人です", reading: "후타리데스", ko: "두 명이에요" },
        { local: "これをください", reading: "코레오 쿠다사이", ko: "이거 주세요" },
        { local: "おすすめは何ですか？", reading: "오스스메와 난데스카", ko: "추천 메뉴가 뭐예요?" },
        { local: "持ち帰りでお願いします", reading: "모치카에리데 오네가이시마스", ko: "포장해 주세요" },
        { local: "えび・かにのアレルギーがあります", reading: "에비 카니노 아레루기가 아리마스", ko: "새우·게 알레르기가 있어요" },
        { local: "カードは使えますか？", reading: "카도와 츠카에마스카", ko: "카드 되나요?" },
        { local: "お会計お願いします", reading: "오카이케 오네가이시마스", ko: "계산할게요" },
      ],
    },
    {
      title: "쇼핑·편의점·드럭스토어",
      icon: "shop",
      phrases: [
        { local: "免税できますか？", reading: "멘제 데키마스카", ko: "면세 되나요?" },
        { local: "袋はいりません", reading: "후쿠로와 이리마센", ko: "봉투는 필요 없어요" },
        { local: "袋をください", reading: "후쿠로오 쿠다사이", ko: "봉투 주세요" },
        { local: "温めてください", reading: "아타타메테 쿠다사이", ko: "데워 주세요 (편의점 도시락)" },
        { local: "これはどこにありますか？", reading: "코레와 도코니 아리마스카", ko: "이거 어디 있어요? (사진 보여주며)" },
        { local: "頭痛薬はありますか？", reading: "즈츠야쿠와 아리마스카", ko: "두통약 있나요?" },
        { local: "風邪薬はありますか？", reading: "카제구스리와 아리마스카", ko: "감기약 있나요?" },
      ],
    },
    {
      title: "교통",
      icon: "train",
      phrases: [
        { local: "この住所までお願いします", reading: "코노 쥬쇼마데 오네가이시마스", ko: "(택시) 이 주소로 가 주세요" },
        { local: "この電車はここに行きますか？", reading: "코노 덴샤와 코코니 이키마스카", ko: "이 전철 여기 가나요? (지도 보여주며)" },
        { local: "一番近い駅はどこですか？", reading: "이치반 치카이 에키와 도코데스카", ko: "가장 가까운 역이 어디예요?" },
        { local: "ICカードにチャージしたいです", reading: "아이시 카도니 챠지 시타이데스", ko: "교통카드 충전하고 싶어요" },
        { local: "乗り過ごしました", reading: "노리스고시마시타", ko: "내릴 역을 지나쳤어요" },
      ],
    },
    {
      title: "숙소·생활",
      icon: "home",
      phrases: [
        { local: "チェックインお願いします", reading: "첵쿠인 오네가이시마스", ko: "체크인할게요" },
        { local: "荷物を預かってもらえますか？", reading: "니모츠오 아즈캇테 모라에마스카", ko: "짐 맡아 주실 수 있나요?" },
        { local: "ゴミはどこに捨てればいいですか？", reading: "고미와 도코니 스테레바 이이데스카", ko: "쓰레기는 어디에 버리면 돼요?" },
        { local: "ゴミの日はいつですか？", reading: "고미노 히와 이츠데스카", ko: "쓰레기 내놓는 날이 언제예요?" },
        { local: "コインランドリーはどこですか？", reading: "코인란도리와 도코데스카", ko: "빨래방 어디예요?" },
        { local: "お湯が出ません", reading: "오유가 데마센", ko: "뜨거운 물이 안 나와요" },
      ],
    },
    {
      title: "병원·약국",
      icon: "health",
      phrases: [
        { local: "熱があります", reading: "네츠가 아리마스", ko: "열이 있어요" },
        { local: "頭が痛いです", reading: "아타마가 이타이데스", ko: "머리가 아파요" },
        { local: "お腹が痛いです", reading: "오나카가 이타이데스", ko: "배가 아파요" },
        { local: "喉が痛いです", reading: "노도가 이타이데스", ko: "목이 아파요" },
        { local: "咳が出ます", reading: "세키가 데마스", ko: "기침이 나요" },
        { local: "下痢をしています", reading: "게리오 시테이마스", ko: "설사를 해요" },
        { local: "処方箋なしで買える薬はありますか？", reading: "쇼호센 나시데 카에루 쿠스리와 아리마스카", ko: "처방전 없이 살 수 있는 약 있어요?" },
        { local: "海外旅行保険に入っています", reading: "카이가이료코 호켄니 하잇테이마스", ko: "해외여행자 보험이 있어요" },
        { local: "韓国語が話せる病院はありますか？", reading: "칸코쿠고가 하나세루 뵤인와 아리마스카", ko: "한국어 되는 병원 있어요?" },
      ],
    },
    {
      title: "긴급",
      icon: "alert",
      phrases: [
        { local: "助けてください", reading: "타스케테 쿠다사이", ko: "도와주세요" },
        { local: "救急車を呼んでください", reading: "큐큐샤오 욘데 쿠다사이", ko: "구급차 불러 주세요" },
        { local: "警察を呼んでください", reading: "케이사츠오 욘데 쿠다사이", ko: "경찰 불러 주세요" },
        { local: "病院に行きたいです", reading: "뵤인니 이키타이데스", ko: "병원에 가고 싶어요" },
        { local: "財布をなくしました", reading: "사이후오 나쿠시마시타", ko: "지갑을 잃어버렸어요" },
        { local: "パスポートをなくしました", reading: "파스포토오 나쿠시마시타", ko: "여권을 잃어버렸어요" },
      ],
    },
  ],
  info: [
    {
      title: "긴급 전화",
      body: "경찰 110 · 구급차·소방 119 (무료, 휴대폰 가능). 영어·한국어 통역은 아래 방일 외국인 핫라인.",
      tel: [
        { label: "경찰", number: "110" },
        { label: "구급·소방", number: "119" },
      ],
    },
    {
      title: "Japan Visitor Hotline (일본정부관광국, 24시간)",
      body: "사고·질병·재해 때 외국어 안내 (영어·한국어 등).",
      tel: [{ label: "방일 외국인 핫라인", number: "+81-50-3816-2787" }],
    },
    CONSULAR_CALL_CENTER,
    {
      title: "체류",
      body: "한국 여권은 관광 목적 무비자 90일. 한 달 살기는 그대로 OK, 단 일·유학은 안 돼.",
    },
    {
      title: "면세",
      body: "여권 원본 필수. 보통 같은 날 같은 가게에서 세전 5,000엔 이상. 2026년 11월부터는 매장에서 세금까지 내고, 출국할 때 공항에서 돌려받는 환급 방식 — 영수증·물건을 출국 때까지 챙겨 둬.",
    },
    {
      title: "쓰레기",
      body: "지역마다 요일·분류가 달라 (타는 쓰레기 · 안 타는 쓰레기 · 캔·병·페트병 · 자원). 숙소 안내문이나 집주인에게 꼭 확인. 길에 쓰레기통이 적으니 작은 봉투를 들고 다니면 편해.",
    },
    {
      title: "전기",
      body: "100V, 11자 모양 A타입 콘센트. 한국 220V 제품은 '100-240V' 표시(프리볼트)인지 확인하고 돼지코 사용.",
    },
    {
      title: "돈",
      body: "팁 문화 없음. 작은 식당·시장은 현금만 받는 곳이 아직 있어. 편의점(세븐일레븐 등) ATM에서 해외 카드로 엔화 인출 가능.",
    },
    {
      title: "교통카드",
      body: "Suica·ICOCA·PASMO 같은 IC카드는 전국 대부분 호환. 아이폰은 지갑 앱에 Suica를 추가해 바로 충전·사용 가능.",
    },
    {
      title: "편의점",
      body: "세븐일레븐·로손·패밀리마트에서 ATM, 복사·프린트, 택배 보내기, 공연·전시 티켓 발권까지 돼. 도시락은 '데워 주세요' 한마디.",
    },
    {
      title: "짐 보내기 (택배)",
      body: "편의점·호텔 프런트에서 택배(타큐빈 등)로 공항↔숙소 짐을 보낼 수 있어. 한 달 살기 이사처럼 큰 짐 옮길 때 편해 — 보통 다음 날 도착.",
    },
    {
      title: "물",
      body: "수돗물은 그대로 마셔도 돼. 생수 대신 텀블러를 쓰면 한 달이면 꽤 아껴.",
    },
    {
      title: "지진·재해",
      body: "흔들리면 탁자 밑으로, 문을 열어 출구 확보. 일본정부관광국 'Safety tips' 앱을 깔면 지진·쓰나미 경보를 한국어로 받아.",
    },
  ],
};

const TAIWAN: LocalGuide = {
  country: "대만",
  lang: "zh-TW",
  currency: "TWD",
  groups: [
    {
      title: "기본",
      icon: "hand",
      phrases: [
        { local: "你好", reading: "니 하오", ko: "안녕하세요" },
        { local: "謝謝", reading: "셰셰", ko: "감사합니다" },
        { local: "不好意思", reading: "뿌 하오 이스", ko: "실례합니다 · 저기요" },
        { local: "我不會說中文", reading: "워 부후이 숴 중원", ko: "중국어를 못해요" },
      ],
    },
    {
      title: "식당·카페",
      icon: "food",
      phrases: [
        { local: "我要這個", reading: "워 야오 저거", ko: "이거 주세요" },
        { local: "內用", reading: "네이용", ko: "먹고 갈게요" },
        { local: "外帶", reading: "와이따이", ko: "포장이요" },
        { local: "不要香菜", reading: "부야오 샹차이", ko: "고수 빼 주세요" },
        { local: "少冰、半糖", reading: "샤오빙, 반탕", ko: "(음료) 얼음 적게, 당도 반" },
        { local: "買單", reading: "마이딴", ko: "계산할게요" },
      ],
    },
    {
      title: "쇼핑·교통",
      icon: "shop",
      phrases: [
        { local: "多少錢？", reading: "뚜어샤오 치엔", ko: "얼마예요?" },
        { local: "可以刷卡嗎？", reading: "커이 솨카 마", ko: "카드 되나요?" },
        { local: "不用袋子", reading: "부용 따이즈", ko: "봉투는 필요 없어요" },
        { local: "請到這個地址", reading: "칭 따오 저거 띠즈", ko: "(택시) 이 주소로 가 주세요" },
        { local: "捷運站在哪裡？", reading: "지에윈잔 짜이 나리", ko: "MRT역이 어디예요?" },
      ],
    },
    {
      title: "긴급",
      icon: "alert",
      phrases: [
        { local: "請幫幫我", reading: "칭 빵빵 워", ko: "도와주세요" },
        { local: "請叫救護車", reading: "칭 쟈오 지우후처", ko: "구급차 불러 주세요" },
        { local: "我的護照不見了", reading: "워더 후자오 부젠러", ko: "여권을 잃어버렸어요" },
      ],
    },
  ],
  info: [
    {
      title: "긴급 전화",
      body: "경찰 110 · 구급차·소방 119.",
      tel: [
        { label: "경찰", number: "110" },
        { label: "구급·소방", number: "119" },
      ],
    },
    CONSULAR_CALL_CENTER,
    { title: "체류", body: "한국 여권은 무비자 90일. 입국 전 온라인 입국신고서 작성." },
    { title: "전기", body: "110V, 11자 A타입 콘센트 — 돼지코 필요. 220V 전용 제품은 못 씀." },
    { title: "교통·돈", body: "이지카드(悠遊卡)로 MRT·버스·편의점 결제. 야시장·노점은 현금 위주. 팁 문화 거의 없음." },
  ],
};

const THAILAND: LocalGuide = {
  country: "태국",
  lang: "th-TH",
  currency: "THB",
  groups: [
    {
      title: "기본",
      icon: "hand",
      phrases: [
        { local: "สวัสดีครับ/ค่ะ", reading: "싸왓디 캅/카", ko: "안녕하세요 (남자 캅, 여자 카)" },
        { local: "ขอบคุณครับ/ค่ะ", reading: "컵쿤 캅/카", ko: "감사합니다" },
        { local: "ขอโทษครับ/ค่ะ", reading: "커톳 캅/카", ko: "죄송해요 · 실례합니다" },
      ],
    },
    {
      title: "식당·쇼핑",
      icon: "food",
      phrases: [
        { local: "เอาอันนี้", reading: "아오 안니", ko: "이거 주세요" },
        { local: "ไม่เผ็ด", reading: "마이 펫", ko: "안 맵게 해 주세요" },
        { local: "เผ็ดนิดหน่อย", reading: "펫 닛너이", ko: "조금만 맵게" },
        { local: "เท่าไหร่ครับ/คะ", reading: "타오라이 캅/카", ko: "얼마예요?" },
        { local: "ลดได้ไหม", reading: "롯 다이 마이", ko: "깎아 줄 수 있어요?" },
        { local: "เช็คบิลครับ/ค่ะ", reading: "첵빈 캅/카", ko: "계산할게요" },
      ],
    },
    {
      title: "교통",
      icon: "train",
      phrases: [
        { local: "ไปที่นี่", reading: "빠이 티 니", ko: "(택시) 여기로 가 주세요" },
        { local: "เปิดมิเตอร์ได้ไหม", reading: "쁘엇 미터 다이 마이", ko: "미터기 켜 주실래요?" },
      ],
    },
    {
      title: "긴급",
      icon: "alert",
      phrases: [
        { local: "ช่วยด้วย", reading: "추어이 두어이", ko: "도와주세요" },
        { local: "ไปโรงพยาบาล", reading: "빠이 롱파야반", ko: "병원에 가 주세요" },
      ],
    },
  ],
  info: [
    {
      title: "긴급 전화",
      body: "관광경찰 1155 (영어 가능) · 경찰 191 · 구급차 1669.",
      tel: [
        { label: "관광경찰", number: "1155" },
        { label: "경찰", number: "191" },
        { label: "구급차", number: "1669" },
      ],
    },
    CONSULAR_CALL_CENTER,
    { title: "전기", body: "220V. 한국 플러그가 대부분 그대로 맞지만 콘센트 모양이 섞여 있어 멀티 어댑터가 안전." },
    { title: "돈", body: "택시는 미터기 사용 요청, 안 되면 그랩(Grab) 같은 앱이 편해. 사원은 어깨·무릎 가리는 옷." },
  ],
};

const VIETNAM: LocalGuide = {
  country: "베트남",
  lang: "vi-VN",
  currency: "VND",
  groups: [
    {
      title: "기본",
      icon: "hand",
      phrases: [
        { local: "Xin chào", reading: "씬 짜오", ko: "안녕하세요" },
        { local: "Cảm ơn", reading: "깜 언", ko: "감사합니다" },
        { local: "Xin lỗi", reading: "씬 로이", ko: "죄송해요 · 실례합니다" },
      ],
    },
    {
      title: "식당·쇼핑",
      icon: "food",
      phrases: [
        { local: "Cho tôi cái này", reading: "쪼 또이 까이 나이", ko: "이거 주세요" },
        { local: "Không bỏ rau mùi", reading: "콤 보 자우 무이", ko: "고수 빼 주세요" },
        { local: "Bao nhiêu tiền?", reading: "바오 니우 띠엔", ko: "얼마예요?" },
        { local: "Tính tiền", reading: "띤 띠엔", ko: "계산할게요" },
      ],
    },
    {
      title: "교통·긴급",
      icon: "alert",
      phrases: [
        { local: "Cho tôi đến địa chỉ này", reading: "쪼 또이 덴 디아 찌 나이", ko: "(택시) 이 주소로 가 주세요" },
        { local: "Giúp tôi với", reading: "줍 또이 버이", ko: "도와주세요" },
        { local: "Gọi xe cấp cứu", reading: "고이 쎄 껍 끄우", ko: "구급차 불러 주세요" },
      ],
    },
  ],
  info: [
    {
      title: "긴급 전화",
      body: "경찰 113 · 소방 114 · 구급차 115.",
      tel: [
        { label: "경찰", number: "113" },
        { label: "소방", number: "114" },
        { label: "구급차", number: "115" },
      ],
    },
    CONSULAR_CALL_CENTER,
    { title: "돈", body: "동(VND)은 0이 많아 지폐 혼동 주의 (10,000과 100,000). 이동은 그랩(Grab) 앱이 흥정 없이 편해." },
  ],
};

const BY_TIMEZONE: Record<string, LocalGuide> = {
  "Asia/Tokyo": JAPAN,
  "Asia/Taipei": TAIWAN,
  "Asia/Bangkok": THAILAND,
  "Asia/Ho_Chi_Minh": VIETNAM,
};

// 장소 추가의 '근처에서 찾기' 칩 — 가게 이름 대신 종류로 찾을 때 자주 쓰는 말.
const NEARBY_DEFAULT = ["카페", "맛집", "편의점", "슈퍼마켓", "약국", "빨래방"];
const NEARBY_BY_TIMEZONE: Record<string, string[]> = {
  "Asia/Tokyo": ["라멘", "스시", "규동", "이자카야", "카페", "편의점", "드럭스토어", "슈퍼", "코인세탁", "100엔샵", "ATM", "온천"],
  "Asia/Taipei": ["우육면", "버블티", "야시장", "딤섬", "카페", "편의점", "까르푸", "약국"],
  "Asia/Bangkok": ["팟타이", "쏨땀", "마사지", "카페", "세븐일레븐", "약국", "야시장"],
  "Asia/Ho_Chi_Minh": ["쌀국수", "반미", "카페", "마사지", "편의점", "약국"],
};

export function nearbyKeywordsFor(timezone: string): string[] {
  return NEARBY_BY_TIMEZONE[timezone] ?? NEARBY_DEFAULT;
}

// 여행 시기별 현지 팁 (월 1–12). 매년 반복되는 큰 흐름만 — 날짜가 바뀌는 행사는 "보통"으로.
const JP_SEASONS: Record<number, string> = {
  1: "연초 첫 영업일 전후 백화점·쇼핑몰 '후쿠부쿠로(복주머니)' 세일. 1/1–3은 쉬는 가게가 많고, 신사 첫 참배(하츠모데)로 붐벼.",
  2: "가장 추운 달. 홋카이도는 눈 축제 시즌(보통 2월 초), 숙소 난방·가습기 확인.",
  3: "졸업·이사 철이라 역·이사 업체가 붐벼. 하순부터 남쪽부터 벚꽃 시작.",
  4: "벚꽃 절정(도쿄는 보통 3월 말–4월 초). 말에 골든위크 시작 — 숙소·신칸센 일찍 예약.",
  5: "골든위크(5/3–5/5 전후) 이후엔 한산하고 날씨 좋음 — 한 달 살기 좋은 때.",
  6: "장마(츠유) — 접는 우산·빨래 실내 건조 대비. 수국 명소가 예뻐.",
  7: "장마 끝나면 무더위·습도. 하순부터 불꽃놀이(하나비) 시즌, 유카타 차림 많음.",
  8: "가장 더운 달 + 오봉(8/13–16 전후) 귀성 인파. 열사병 주의, 편의점 아이스·이온음료 상비.",
  9: "태풍이 잦은 달 — 운행 중단 안내 확인. 늦더위 계속.",
  10: "선선하고 맑은 날 많음. 할로윈(시부야 등) 혼잡, 산간 지역은 단풍 시작.",
  11: "도시 단풍 절정(보통 11월 말–12월 초). 일루미네이션 시작.",
  12: "일루미네이션·크리스마스 마켓. 12/29경부터 연말연시 휴무 — 장보기는 미리, 대청소 쓰레기 수거일 확인.",
};
const SEASONS_BY_TIMEZONE: Record<string, Record<number, string>> = { "Asia/Tokyo": JP_SEASONS };

/** 여행이 걸친 달들의 시기 팁 (순서대로, 중복 없이) */
export function seasonTipsFor(timezone: string, months: number[]): { month: number; text: string }[] {
  const table = SEASONS_BY_TIMEZONE[timezone];
  if (!table) return [];
  return [...new Set(months)].filter((m) => table[m]).map((m) => ({ month: m, text: table[m] }));
}

export function localGuideFor(timezone: string): LocalGuide | null {
  return BY_TIMEZONE[timezone] ?? null;
}
