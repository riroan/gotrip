// '살 것' 항목 → 일본어 상품 이름 — 점원에게 보여주거나 선반에서 글자를 찾는 용.
// 긴 말부터 맞춰 봄 ("빨래 세제" 가 "세제" 보다 먼저, "두통약" 이 "약" 보다 먼저).
export type Shop = "drug" | "home" | "super" | "gift";
type Word = { shop: Shop; keys: string[]; ja: string; reading: string };

const WORDS: Word[] = [
  // 드럭스토어
  { shop: "drug", keys: ["휴족시간", "다리 파스"], ja: "休足時間", reading: "큐소쿠지칸" },
  { shop: "drug", keys: ["동전파스", "동전 파스", "로이히"], ja: "ロイヒつぼ膏", reading: "로이히 츠보코" },
  { shop: "drug", keys: ["파스"], ja: "湿布", reading: "싯푸" },
  { shop: "drug", keys: ["안약", "인공눈물"], ja: "目薬", reading: "메구스리" },
  { shop: "drug", keys: ["두통약", "진통제"], ja: "頭痛薬", reading: "즈츠야쿠" },
  { shop: "drug", keys: ["감기약"], ja: "風邪薬", reading: "카제구스리" },
  { shop: "drug", keys: ["소화제", "위장약"], ja: "胃腸薬", reading: "이쵸야쿠" },
  { shop: "drug", keys: ["지사제", "설사약"], ja: "下痢止め", reading: "게리도메" },
  { shop: "drug", keys: ["멀미약"], ja: "酔い止め", reading: "요이도메" },
  { shop: "drug", keys: ["비염약", "알레르기약"], ja: "鼻炎薬", reading: "비엔야쿠" },
  { shop: "drug", keys: ["모기약", "벌레 물린"], ja: "虫刺されの薬", reading: "무시사사레노 쿠스리" },
  { shop: "drug", keys: ["모기기피제", "모기 기피제"], ja: "虫よけスプレー", reading: "무시요케 스푸레" },
  { shop: "drug", keys: ["밴드", "반창고"], ja: "絆創膏", reading: "반소코" },
  { shop: "drug", keys: ["마스크팩", "마스크 팩", "시트팩"], ja: "フェイスマスク", reading: "훼이스 마스쿠" },
  { shop: "drug", keys: ["마스크"], ja: "マスク", reading: "마스쿠" },
  { shop: "drug", keys: ["선크림", "썬크림"], ja: "日焼け止め", reading: "히야케도메" },
  { shop: "drug", keys: ["폼클렌징", "세안제", "클렌징폼"], ja: "洗顔フォーム", reading: "센간 훠무" },
  { shop: "drug", keys: ["클렌징"], ja: "クレンジング", reading: "쿠렌징구" },
  { shop: "drug", keys: ["핸드크림"], ja: "ハンドクリーム", reading: "한도 쿠리무" },
  { shop: "drug", keys: ["립밤"], ja: "リップクリーム", reading: "릿푸 쿠리무" },
  { shop: "drug", keys: ["핫팩", "손난로"], ja: "カイロ", reading: "카이로" },
  { shop: "drug", keys: ["생리대"], ja: "生理用ナプキン", reading: "세이리요 나푸킨" },
  { shop: "drug", keys: ["면봉"], ja: "綿棒", reading: "멘보" },
  { shop: "drug", keys: ["면도기"], ja: "カミソリ", reading: "카미소리" },
  { shop: "drug", keys: ["콘택트렌즈 세척액", "렌즈 세척액", "렌즈액"], ja: "コンタクトの洗浄液", reading: "콘타쿠토노 센죠에키" },
  { shop: "drug", keys: ["입욕제"], ja: "入浴剤", reading: "뉴요쿠자이" },
  { shop: "drug", keys: ["비타민"], ja: "ビタミン剤", reading: "비타민자이" },
  { shop: "drug", keys: ["염색약"], ja: "白髪染め・ヘアカラー", reading: "시라가조메 · 헤아카라" },
  // 생활용품
  { shop: "home", keys: ["섬유유연제"], ja: "柔軟剤", reading: "쥬난자이" },
  { shop: "home", keys: ["주방 세제", "주방세제", "설거지"], ja: "食器用洗剤", reading: "숏키요 센자이" },
  { shop: "home", keys: ["세탁 세제", "빨래 세제", "세탁세제", "세제"], ja: "洗濯洗剤", reading: "센타쿠 센자이" },
  { shop: "home", keys: ["세탁망", "빨래망"], ja: "洗濯ネット", reading: "센타쿠 넷토" },
  { shop: "home", keys: ["빨래집게"], ja: "洗濯ばさみ", reading: "센타쿠바사미" },
  { shop: "home", keys: ["수세미"], ja: "スポンジ", reading: "스폰지" },
  { shop: "home", keys: ["키친타월", "키친타올"], ja: "キッチンペーパー", reading: "킷친 페파" },
  { shop: "home", keys: ["물티슈"], ja: "ウェットティッシュ", reading: "웻토 팃슈" },
  { shop: "home", keys: ["휴지", "화장지", "두루마리"], ja: "トイレットペーパー", reading: "토이렛토 페파" },
  { shop: "home", keys: ["티슈", "각티슈"], ja: "ティッシュ", reading: "팃슈" },
  { shop: "home", keys: ["쓰레기봉투", "쓰레기 봉투", "종량제", "종량제봉투"], ja: "ゴミ袋", reading: "고미부쿠로" },
  { shop: "home", keys: ["지퍼백"], ja: "ジッパー付き保存袋", reading: "짓파츠키 호존부쿠로" },
  { shop: "home", keys: ["랩"], ja: "ラップ", reading: "랏푸" },
  { shop: "home", keys: ["샴푸"], ja: "シャンプー", reading: "샴푸" },
  { shop: "home", keys: ["린스", "컨디셔너"], ja: "コンディショナー", reading: "콘디쇼나" },
  { shop: "home", keys: ["바디워시", "바디 워시"], ja: "ボディソープ", reading: "보디 소푸" },
  { shop: "home", keys: ["비누"], ja: "石けん", reading: "섹켄" },
  { shop: "home", keys: ["치약"], ja: "歯磨き粉", reading: "하미가키코" },
  { shop: "home", keys: ["칫솔"], ja: "歯ブラシ", reading: "하부라시" },
  { shop: "home", keys: ["수건", "타월"], ja: "タオル", reading: "타오루" },
  { shop: "home", keys: ["슬리퍼"], ja: "スリッパ", reading: "스릿파" },
  { shop: "home", keys: ["우산"], ja: "傘", reading: "카사" },
  { shop: "home", keys: ["보조배터리", "보조 배터리"], ja: "モバイルバッテリー", reading: "모바이루 밧테리" },
  { shop: "home", keys: ["건전지", "배터리"], ja: "乾電池", reading: "칸덴치" },
  { shop: "home", keys: ["멀티탭"], ja: "電源タップ", reading: "덴겐 탓푸" },
  { shop: "home", keys: ["돼지코", "어댑터"], ja: "変換プラグ", reading: "헨칸 푸라구" },
  { shop: "home", keys: ["충전 케이블", "충전기", "충전케이블"], ja: "充電ケーブル", reading: "쥬덴 케부루" },
  { shop: "home", keys: ["양말"], ja: "靴下", reading: "쿠츠시타" },
  { shop: "home", keys: ["옷걸이"], ja: "ハンガー", reading: "항가" },
  // 장보기
  { shop: "super", keys: ["곤약젤리"], ja: "こんにゃくゼリー", reading: "콘냐쿠 제리" },
  { shop: "super", keys: ["컵라면"], ja: "カップ麺", reading: "캇푸멘" },
  { shop: "super", keys: ["즉석밥", "햇반"], ja: "パックご飯", reading: "팍쿠 고항" },
  { shop: "super", keys: ["쌀"], ja: "お米", reading: "오코메" },
  { shop: "super", keys: ["낫토", "낫또"], ja: "納豆", reading: "낫토" },
  { shop: "super", keys: ["두부"], ja: "豆腐", reading: "토후" },
  { shop: "super", keys: ["계란", "달걀"], ja: "卵", reading: "타마고" },
  { shop: "super", keys: ["우유"], ja: "牛乳", reading: "규뉴" },
  { shop: "super", keys: ["두유"], ja: "豆乳", reading: "토뉴" },
  { shop: "super", keys: ["요거트", "요구르트"], ja: "ヨーグルト", reading: "요구루토" },
  { shop: "super", keys: ["식빵"], ja: "食パン", reading: "쇼쿠팡" },
  { shop: "super", keys: ["버터"], ja: "バター", reading: "바타" },
  { shop: "super", keys: ["치즈"], ja: "チーズ", reading: "치즈" },
  { shop: "super", keys: ["간장"], ja: "しょうゆ", reading: "쇼유" },
  { shop: "super", keys: ["소금"], ja: "塩", reading: "시오" },
  { shop: "super", keys: ["설탕"], ja: "砂糖", reading: "사토" },
  { shop: "super", keys: ["식용유"], ja: "サラダ油", reading: "사라다유" },
  { shop: "super", keys: ["참기름"], ja: "ごま油", reading: "고마아부라" },
  { shop: "super", keys: ["된장", "미소"], ja: "味噌", reading: "미소" },
  { shop: "super", keys: ["김치"], ja: "キムチ", reading: "키무치" },
  { shop: "super", keys: ["생수", "물"], ja: "水", reading: "미즈" },
  { shop: "super", keys: ["보리차"], ja: "麦茶", reading: "무기차" },
  { shop: "super", keys: ["이온음료"], ja: "スポーツドリンク", reading: "스포츠 도린쿠" },
  { shop: "super", keys: ["맥주"], ja: "ビール", reading: "비루" },
  { shop: "home", keys: ["커피 필터", "커피필터"], ja: "コーヒーフィルター", reading: "코히 휘루타" },
  { shop: "super", keys: ["감자칩"], ja: "ポテトチップス", reading: "포테토 칩푸스" },
  { shop: "super", keys: ["커피"], ja: "コーヒー", reading: "코히" },
  { shop: "super", keys: ["양파"], ja: "玉ねぎ", reading: "타마네기" },
  { shop: "super", keys: ["감자"], ja: "じゃがいも", reading: "쟈가이모" },
  { shop: "super", keys: ["대파"], ja: "長ねぎ", reading: "나가네기" },
  { shop: "super", keys: ["마늘"], ja: "にんにく", reading: "닌니쿠" },
  { shop: "super", keys: ["양배추"], ja: "キャベツ", reading: "캬베츠" },
  { shop: "super", keys: ["바나나"], ja: "バナナ", reading: "바나나" },
  { shop: "super", keys: ["사과"], ja: "りんご", reading: "링고" },
  { shop: "super", keys: ["귤"], ja: "みかん", reading: "미칸" },
  // 기념품
  { shop: "gift", keys: ["말차", "녹차"], ja: "抹茶のお菓子", reading: "맛차노 오카시" },
  { shop: "gift", keys: ["킷캣"], ja: "キットカット", reading: "킷토캇토" },
  { shop: "gift", keys: ["후리카케"], ja: "ふりかけ", reading: "후리카케" },
  { shop: "gift", keys: ["카레"], ja: "カレールー", reading: "카레루" },
  { shop: "gift", keys: ["위스키"], ja: "ウイスキー", reading: "위스키" },
  { shop: "gift", keys: ["젓가락"], ja: "お箸", reading: "오하시" },
  { shop: "gift", keys: ["마스킹테이프", "마스킹 테이프"], ja: "マスキングテープ", reading: "마스킹구 테푸" },
  { shop: "gift", keys: ["손톱깎이"], ja: "爪切り", reading: "츠메키리" },
];

const FLAT = WORDS.flatMap((w) => w.keys.map((k) => ({ k, w }))).sort((a, b) => b.k.length - a.k.length);

/** 살 것을 가게별로 묶을 때의 순서와 이름 */
export const SHOPS: { id: Shop | null; label: string }[] = [
  { id: "super", label: "슈퍼" },
  { id: "drug", label: "드럭스토어" },
  { id: "home", label: "생활용품·백엔샵" },
  { id: "gift", label: "기념품" },
  { id: null, label: "그 밖에" },
];

// 우리말은 물건 이름이 끝에 옴 — '감자칩'은 감자가, '우유식빵'은 우유가 아님. 그래서 낱말의 끝이 맞을 때만.
// 한 글자(물·쌀·랩·귤)는 낱말이 딱 그것일 때만 — '선물'·'스크랩' 에 걸리지 않게
function find(text: string) {
  const words = text.split(/[\s·,/()0-9a-zA-Z]+/).map((w) => w.replace(/(?<=..)(?:리필|세트|묶음)$/, ""));
  return FLAT.find(({ k }) => (k.includes(" ") ? text.includes(k) : words.some((w) => (k.length === 1 ? w === k : w.endsWith(k)))))?.w;
}

/** 어디서 사는 물건인지. "선물"·"기념품" 이라고 적었으면 기념품 */
export function shopOf(text: string): Shop | null {
  if (/선물|기념품|오미야게/.test(text)) return "gift";
  return (find(text) ?? WORDS.find((w) => w.ja.length >= 2 && text.includes(w.ja)))?.shop ?? null;
}

export type BuyWord = { ja: string; reading: string };

export function buyWord(text: string): BuyWord | null {
  // 이미 일본어로 적어 둔 것은 그대로 보여주면 됨
  const own = text.match(/[\u3040-\u30ff\u4e00-\u9fff][\u3040-\u30ff\u4e00-\u9fffー・]*/)?.[0];
  if (own && own.length >= 2) return { ja: own, reading: "" };
  const hit = find(text);
  return hit ? { ja: hit.ja, reading: hit.reading } : null;
}

/** 점원에게 — "○○はありますか？" */
export function askFor(w: BuyWord): { local: string; reading: string } {
  return { local: `${w.ja}はありますか？`, reading: w.reading ? `${w.reading}와 아리마스카?` : "~와 아리마스카? (있나요?)" };
}
