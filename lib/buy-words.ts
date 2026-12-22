// '살 것' 항목 → 일본어 상품 이름 — 점원에게 보여주거나 선반에서 글자를 찾는 용.
// 긴 말부터 맞춰 봄 ("빨래 세제" 가 "세제" 보다 먼저, "두통약" 이 "약" 보다 먼저).
type Word = { keys: string[]; ja: string; reading: string };

const WORDS: Word[] = [
  // 드럭스토어
  { keys: ["휴족시간", "다리 파스"], ja: "休足時間", reading: "큐소쿠지칸" },
  { keys: ["동전파스", "동전 파스", "로이히"], ja: "ロイヒつぼ膏", reading: "로이히 츠보코" },
  { keys: ["파스"], ja: "湿布", reading: "싯푸" },
  { keys: ["안약", "인공눈물"], ja: "目薬", reading: "메구스리" },
  { keys: ["두통약", "진통제"], ja: "頭痛薬", reading: "즈츠야쿠" },
  { keys: ["감기약"], ja: "風邪薬", reading: "카제구스리" },
  { keys: ["소화제", "위장약"], ja: "胃腸薬", reading: "이쵸야쿠" },
  { keys: ["지사제", "설사약"], ja: "下痢止め", reading: "게리도메" },
  { keys: ["멀미약"], ja: "酔い止め", reading: "요이도메" },
  { keys: ["비염약", "알레르기약"], ja: "鼻炎薬", reading: "비엔야쿠" },
  { keys: ["모기약", "벌레 물린"], ja: "虫刺されの薬", reading: "무시사사레노 쿠스리" },
  { keys: ["모기기피제", "모기 기피제"], ja: "虫よけスプレー", reading: "무시요케 스푸레" },
  { keys: ["밴드", "반창고"], ja: "絆創膏", reading: "반소코" },
  { keys: ["마스크팩", "마스크 팩", "시트팩"], ja: "フェイスマスク", reading: "훼이스 마스쿠" },
  { keys: ["마스크"], ja: "マスク", reading: "마스쿠" },
  { keys: ["선크림", "썬크림"], ja: "日焼け止め", reading: "히야케도메" },
  { keys: ["폼클렌징", "세안제", "클렌징폼"], ja: "洗顔フォーム", reading: "센간 훠무" },
  { keys: ["클렌징"], ja: "クレンジング", reading: "쿠렌징구" },
  { keys: ["핸드크림"], ja: "ハンドクリーム", reading: "한도 쿠리무" },
  { keys: ["립밤"], ja: "リップクリーム", reading: "릿푸 쿠리무" },
  { keys: ["핫팩", "손난로"], ja: "カイロ", reading: "카이로" },
  { keys: ["생리대"], ja: "生理用ナプキン", reading: "세이리요 나푸킨" },
  { keys: ["면봉"], ja: "綿棒", reading: "멘보" },
  { keys: ["면도기"], ja: "カミソリ", reading: "카미소리" },
  { keys: ["콘택트렌즈 세척액", "렌즈 세척액", "렌즈액"], ja: "コンタクトの洗浄液", reading: "콘타쿠토노 센죠에키" },
  { keys: ["입욕제"], ja: "入浴剤", reading: "뉴요쿠자이" },
  { keys: ["비타민"], ja: "ビタミン剤", reading: "비타민자이" },
  { keys: ["염색약"], ja: "白髪染め・ヘアカラー", reading: "시라가조메 · 헤아카라" },
  // 생활용품
  { keys: ["섬유유연제"], ja: "柔軟剤", reading: "쥬난자이" },
  { keys: ["주방 세제", "주방세제", "설거지"], ja: "食器用洗剤", reading: "숏키요 센자이" },
  { keys: ["세탁 세제", "빨래 세제", "세탁세제", "세제"], ja: "洗濯洗剤", reading: "센타쿠 센자이" },
  { keys: ["세탁망", "빨래망"], ja: "洗濯ネット", reading: "센타쿠 넷토" },
  { keys: ["빨래집게"], ja: "洗濯ばさみ", reading: "센타쿠바사미" },
  { keys: ["수세미"], ja: "スポンジ", reading: "스폰지" },
  { keys: ["키친타월", "키친타올"], ja: "キッチンペーパー", reading: "킷친 페파" },
  { keys: ["물티슈"], ja: "ウェットティッシュ", reading: "웻토 팃슈" },
  { keys: ["휴지", "화장지", "두루마리"], ja: "トイレットペーパー", reading: "토이렛토 페파" },
  { keys: ["티슈", "각티슈"], ja: "ティッシュ", reading: "팃슈" },
  { keys: ["쓰레기봉투", "쓰레기 봉투", "종량제"], ja: "ゴミ袋", reading: "고미부쿠로" },
  { keys: ["지퍼백"], ja: "ジッパー付き保存袋", reading: "짓파츠키 호존부쿠로" },
  { keys: ["랩"], ja: "ラップ", reading: "랏푸" },
  { keys: ["샴푸"], ja: "シャンプー", reading: "샴푸" },
  { keys: ["린스", "컨디셔너"], ja: "コンディショナー", reading: "콘디쇼나" },
  { keys: ["바디워시", "바디 워시"], ja: "ボディソープ", reading: "보디 소푸" },
  { keys: ["비누"], ja: "石けん", reading: "섹켄" },
  { keys: ["치약"], ja: "歯磨き粉", reading: "하미가키코" },
  { keys: ["칫솔"], ja: "歯ブラシ", reading: "하부라시" },
  { keys: ["수건", "타월"], ja: "タオル", reading: "타오루" },
  { keys: ["슬리퍼"], ja: "スリッパ", reading: "스릿파" },
  { keys: ["우산"], ja: "傘", reading: "카사" },
  { keys: ["건전지", "배터리"], ja: "乾電池", reading: "칸덴치" },
  { keys: ["멀티탭"], ja: "電源タップ", reading: "덴겐 탓푸" },
  { keys: ["돼지코", "어댑터"], ja: "変換プラグ", reading: "헨칸 푸라구" },
  { keys: ["충전 케이블", "충전기", "충전케이블"], ja: "充電ケーブル", reading: "쥬덴 케부루" },
  { keys: ["양말"], ja: "靴下", reading: "쿠츠시타" },
  { keys: ["옷걸이"], ja: "ハンガー", reading: "항가" },
  // 장보기
  { keys: ["곤약젤리"], ja: "こんにゃくゼリー", reading: "콘냐쿠 제리" },
  { keys: ["컵라면"], ja: "カップ麺", reading: "캇푸멘" },
  { keys: ["즉석밥", "햇반"], ja: "パックご飯", reading: "팍쿠 고항" },
  { keys: ["쌀"], ja: "お米", reading: "오코메" },
  { keys: ["낫토", "낫또"], ja: "納豆", reading: "낫토" },
  { keys: ["두부"], ja: "豆腐", reading: "토후" },
  { keys: ["계란", "달걀"], ja: "卵", reading: "타마고" },
  { keys: ["우유"], ja: "牛乳", reading: "규뉴" },
  { keys: ["두유"], ja: "豆乳", reading: "토뉴" },
  { keys: ["요거트", "요구르트"], ja: "ヨーグルト", reading: "요구루토" },
  { keys: ["식빵"], ja: "食パン", reading: "쇼쿠팡" },
  { keys: ["버터"], ja: "バター", reading: "바타" },
  { keys: ["치즈"], ja: "チーズ", reading: "치즈" },
  { keys: ["간장"], ja: "しょうゆ", reading: "쇼유" },
  { keys: ["소금"], ja: "塩", reading: "시오" },
  { keys: ["설탕"], ja: "砂糖", reading: "사토" },
  { keys: ["식용유"], ja: "サラダ油", reading: "사라다유" },
  { keys: ["참기름"], ja: "ごま油", reading: "고마아부라" },
  { keys: ["된장", "미소"], ja: "味噌", reading: "미소" },
  { keys: ["김치"], ja: "キムチ", reading: "키무치" },
  { keys: ["생수", "물"], ja: "水", reading: "미즈" },
  { keys: ["보리차"], ja: "麦茶", reading: "무기차" },
  { keys: ["이온음료"], ja: "スポーツドリンク", reading: "스포츠 도린쿠" },
  { keys: ["맥주"], ja: "ビール", reading: "비루" },
  { keys: ["커피"], ja: "コーヒー", reading: "코히" },
  { keys: ["양파"], ja: "玉ねぎ", reading: "타마네기" },
  { keys: ["감자"], ja: "じゃがいも", reading: "쟈가이모" },
  { keys: ["대파"], ja: "長ねぎ", reading: "나가네기" },
  { keys: ["마늘"], ja: "にんにく", reading: "닌니쿠" },
  { keys: ["양배추"], ja: "キャベツ", reading: "캬베츠" },
  { keys: ["바나나"], ja: "バナナ", reading: "바나나" },
  { keys: ["사과"], ja: "りんご", reading: "링고" },
  { keys: ["귤"], ja: "みかん", reading: "미칸" },
  // 기념품
  { keys: ["말차", "녹차"], ja: "抹茶のお菓子", reading: "맛차노 오카시" },
  { keys: ["킷캣"], ja: "キットカット", reading: "킷토캇토" },
  { keys: ["후리카케"], ja: "ふりかけ", reading: "후리카케" },
  { keys: ["카레"], ja: "カレールー", reading: "카레루" },
  { keys: ["위스키"], ja: "ウイスキー", reading: "위스키" },
  { keys: ["젓가락"], ja: "お箸", reading: "오하시" },
  { keys: ["마스킹테이프", "마스킹 테이프"], ja: "マスキングテープ", reading: "마스킹구 테푸" },
  { keys: ["손톱깎이"], ja: "爪切り", reading: "츠메키리" },
];

const FLAT = WORDS.flatMap((w) => w.keys.map((k) => ({ k, w }))).sort((a, b) => b.k.length - a.k.length);

export type BuyWord = { ja: string; reading: string };

export function buyWord(text: string): BuyWord | null {
  // 이미 일본어로 적어 둔 것은 그대로 보여주면 됨
  const own = text.match(/[\u3040-\u30ff\u4e00-\u9fff][\u3040-\u30ff\u4e00-\u9fffー・]*/)?.[0];
  if (own && own.length >= 2) return { ja: own, reading: "" };
  // 한 글자(물·쌀·랩·귤)는 낱말일 때만 — '물티슈'·'선물'·'스크랩' 에 걸리지 않게
  const words = text.split(/[\s·,/()0-9]+/);
  const hit = FLAT.find(({ k }) => (k.length === 1 ? words.includes(k) : text.includes(k)));
  return hit ? { ja: hit.w.ja, reading: hit.w.reading } : null;
}

/** 점원에게 — "○○はありますか？" */
export function askFor(w: BuyWord): { local: string; reading: string } {
  return { local: `${w.ja}はありますか？`, reading: w.reading ? `${w.reading}와 아리마스카?` : "~와 아리마스카? (있나요?)" };
}
