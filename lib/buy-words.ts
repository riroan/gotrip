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
  { shop: "drug", keys: ["두통약", "진통제"], ja: "頭痛薬", reading: "즈츠우야쿠" },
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
  { shop: "home", keys: ["주방 세제", "주방세제", "식기 세제", "식기세제", "설거지"], ja: "食器用洗剤", reading: "숏키요 센자이" },
  { shop: "home", keys: ["식기세척기 세제", "식기세척기세제", "식세기 세제", "식세기세제"], ja: "食洗機用洗剤", reading: "쇼쿠센키요 센자이" },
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
  { shop: "gift", keys: ["말차"], ja: "抹茶のお菓子", reading: "맛차노 오카시" },
  { shop: "gift", keys: ["킷캣"], ja: "キットカット", reading: "킷토캇토" },
  { shop: "gift", keys: ["후리카케"], ja: "ふりかけ", reading: "후리카케" },
  { shop: "gift", keys: ["카레"], ja: "カレールー", reading: "카레루" },
  { shop: "gift", keys: ["위스키"], ja: "ウイスキー", reading: "위스키" },
  { shop: "gift", keys: ["젓가락"], ja: "お箸", reading: "오하시" },
  { shop: "gift", keys: ["마스킹테이프", "마스킹 테이프"], ja: "マスキングテープ", reading: "마스킹구 테푸" },
  { shop: "gift", keys: ["손톱깎이"], ja: "爪切り", reading: "츠메키리" },
  // 한 달 살면서 해 먹고 치우고 빨래하며 자주 사는 것
  { shop: "drug", keys: ["해열제"], ja: "解熱剤", reading: "게네츠자이" },
  { shop: "drug", keys: ["변비약"], ja: "便秘薬", reading: "벤피야쿠" },
  { shop: "drug", keys: ["연고"], ja: "軟膏", reading: "난코" },
  { shop: "drug", keys: ["소독약"], ja: "消毒液", reading: "쇼도쿠에키" },
  { shop: "drug", keys: ["구내염약", "구내염 약"], ja: "口内炎の薬", reading: "코나이엔노 쿠스리" },
  { shop: "drug", keys: ["체온계"], ja: "体温計", reading: "타이온케이" },
  { shop: "drug", keys: ["로션", "바디로션"], ja: "ボディローション", reading: "보디 로숀" },
  { shop: "drug", keys: ["스킨", "토너"], ja: "化粧水", reading: "케쇼스이" },
  { shop: "drug", keys: ["수분크림"], ja: "保湿クリーム", reading: "호시츠 쿠리무" },
  { shop: "drug", keys: ["샴푸캡", "헤어캡"], ja: "シャワーキャップ", reading: "샤와 캿푸" },
  { shop: "drug", keys: ["헤어오일"], ja: "ヘアオイル", reading: "헤아 오이루" },
  { shop: "drug", keys: ["헤어왁스"], ja: "ヘアワックス", reading: "헤아 왁쿠스" },
  { shop: "drug", keys: ["데오드란트"], ja: "制汗剤", reading: "세이칸자이" },
  { shop: "drug", keys: ["치실"], ja: "デンタルフロス", reading: "덴타루 후로스" },
  { shop: "drug", keys: ["가글", "구강청결제"], ja: "マウスウォッシュ", reading: "마우스 웟슈" },
  { shop: "drug", keys: ["화장솜"], ja: "コットン", reading: "콧톤" },
  { shop: "drug", keys: ["탐폰"], ja: "タンポン", reading: "탐폰" },
  { shop: "drug", keys: ["영양제", "종합비타민"], ja: "サプリメント", reading: "사푸리멘토" },
  { shop: "drug", keys: ["귀마개"], ja: "耳栓", reading: "미미센" },
  { shop: "drug", keys: ["안대"], ja: "アイマスク", reading: "아이마스쿠" },
  { shop: "drug", keys: ["손소독제", "손 소독제"], ja: "手指消毒ジェル", reading: "슈시 쇼도쿠 제루" },
  { shop: "home", keys: ["고무장갑"], ja: "ゴム手袋", reading: "고무 테부쿠로" },
  { shop: "home", keys: ["호일", "쿠킹호일", "알루미늄 호일"], ja: "アルミホイル", reading: "아루미 호이루" },
  { shop: "home", keys: ["행주"], ja: "ふきん", reading: "후킨" },
  { shop: "home", keys: ["돌돌이"], ja: "粘着クリーナー(コロコロ)", reading: "넨챠쿠 쿠리나 (코로코로)" },
  { shop: "home", keys: ["욕실 세제", "욕실세제"], ja: "お風呂用洗剤", reading: "오후로요 센자이" },
  { shop: "home", keys: ["변기 세제", "변기세제", "변기 세정제"], ja: "トイレ用洗剤", reading: "토이레요 센자이" },
  { shop: "home", keys: ["락스", "표백제"], ja: "漂白剤", reading: "효하쿠자이" },
  { shop: "home", keys: ["곰팡이 제거제", "곰팡이제거제"], ja: "カビ取り剤", reading: "카비토리자이" },
  { shop: "home", keys: ["제습제"], ja: "除湿剤", reading: "죠시츠자이" },
  { shop: "home", keys: ["탈취제", "방향제", "페브리즈"], ja: "消臭剤", reading: "쇼슈자이" },
  { shop: "home", keys: ["바퀴벌레약", "바퀴약"], ja: "ゴキブリ駆除剤", reading: "고키부리 쿠죠자이" },
  { shop: "home", keys: ["모기향", "전자모기향"], ja: "蚊取り線香", reading: "카토리 센코" },
  { shop: "home", keys: ["빨래건조대", "빨래 건조대"], ja: "物干しスタンド", reading: "모노호시 스탄도" },
  { shop: "home", keys: ["냄비"], ja: "鍋", reading: "나베" },
  { shop: "home", keys: ["프라이팬", "후라이팬"], ja: "フライパン", reading: "후라이팡" },
  { shop: "home", keys: ["식칼", "부엌칼"], ja: "包丁", reading: "호초" },
  { shop: "home", keys: ["도마"], ja: "まな板", reading: "마나이타" },
  { shop: "home", keys: ["가위"], ja: "はさみ", reading: "하사미" },
  { shop: "home", keys: ["테이프", "박스테이프"], ja: "テープ", reading: "테푸" },
  { shop: "home", keys: ["볼펜"], ja: "ボールペン", reading: "보루펜" },
  { shop: "home", keys: ["택배상자", "박스"], ja: "段ボール", reading: "단보루" },
  { shop: "home", keys: ["이어폰"], ja: "イヤホン", reading: "이야혼" },
  { shop: "home", keys: ["드라이기", "드라이어"], ja: "ドライヤー", reading: "도라이야" },
  { shop: "home", keys: ["전구"], ja: "電球", reading: "덴큐" },
  { shop: "home", keys: ["장갑"], ja: "手袋", reading: "테부쿠로" },
  { shop: "home", keys: ["목도리"], ja: "マフラー", reading: "마후라" },
  { shop: "home", keys: ["내복", "히트텍"], ja: "発熱インナー", reading: "하츠네츠 인나" },
  { shop: "home", keys: ["속옷"], ja: "下着", reading: "시타기" },
  { shop: "home", keys: ["담요"], ja: "毛布", reading: "모후" },
  { shop: "home", keys: ["텀블러", "보온병"], ja: "水筒", reading: "스이토" },
  { shop: "home", keys: ["에코백", "장바구니"], ja: "エコバッグ", reading: "에코밧구" },
  { shop: "super", keys: ["돼지고기"], ja: "豚肉", reading: "부타니쿠" },
  { shop: "super", keys: ["삼겹살"], ja: "豚バラ肉", reading: "부타바라니쿠" },
  { shop: "super", keys: ["목살"], ja: "豚肩ロース", reading: "부타카타 로스" },
  { shop: "super", keys: ["닭고기", "닭다리살"], ja: "鶏もも肉", reading: "토리모모니쿠" },
  { shop: "super", keys: ["닭가슴살"], ja: "鶏むね肉", reading: "토리무네니쿠" },
  { shop: "super", keys: ["소고기"], ja: "牛肉", reading: "규니쿠" },
  { shop: "super", keys: ["다진 고기", "다진고기"], ja: "ひき肉", reading: "히키니쿠" },
  { shop: "super", keys: ["베이컨"], ja: "ベーコン", reading: "베콘" },
  { shop: "super", keys: ["소시지"], ja: "ソーセージ", reading: "소세지" },
  { shop: "super", keys: ["햄"], ja: "ハム", reading: "하무" },
  { shop: "super", keys: ["어묵"], ja: "練り物(ちくわ)", reading: "네리모노 (치쿠와)" },
  { shop: "super", keys: ["연어"], ja: "鮭", reading: "사케" },
  { shop: "super", keys: ["고등어"], ja: "サバ", reading: "사바" },
  { shop: "super", keys: ["새우"], ja: "エビ", reading: "에비" },
  { shop: "super", keys: ["참치캔", "참치 캔"], ja: "ツナ缶", reading: "츠나캉" },
  { shop: "super", keys: ["생선회", "모둠회"], ja: "刺身", reading: "사시미" },
  { shop: "super", keys: ["김"], ja: "海苔", reading: "노리" },
  { shop: "super", keys: ["미역"], ja: "わかめ", reading: "와카메" },
  { shop: "super", keys: ["당근"], ja: "にんじん", reading: "닌진" },
  { shop: "super", keys: ["오이"], ja: "きゅうり", reading: "큐리" },
  { shop: "super", keys: ["토마토", "방울토마토"], ja: "トマト", reading: "토마토" },
  { shop: "super", keys: ["버섯", "표고버섯"], ja: "きのこ", reading: "키노코" },
  { shop: "super", keys: ["시금치"], ja: "ほうれん草", reading: "호렌소" },
  { shop: "super", keys: ["녹차"], ja: "緑茶", reading: "료쿠차" },
  { shop: "super", keys: ["콩나물"], ja: "豆もやし", reading: "마메모야시" },
  { shop: "super", keys: ["숙주", "숙주나물"], ja: "もやし", reading: "모야시" },
  { shop: "super", keys: ["무"], ja: "大根", reading: "다이콘" },
  { shop: "super", keys: ["배추"], ja: "白菜", reading: "하쿠사이" },
  { shop: "super", keys: ["상추"], ja: "サニーレタス", reading: "사니 레타스" },
  { shop: "super", keys: ["고추"], ja: "唐辛子", reading: "토가라시" },
  { shop: "super", keys: ["생강"], ja: "しょうが", reading: "쇼가" },
  { shop: "super", keys: ["고구마"], ja: "さつまいも", reading: "사츠마이모" },
  { shop: "super", keys: ["아보카도"], ja: "アボカド", reading: "아보카도" },
  { shop: "super", keys: ["레몬"], ja: "レモン", reading: "레몬" },
  { shop: "super", keys: ["딸기"], ja: "いちご", reading: "이치고" },
  { shop: "super", keys: ["포도"], ja: "ぶどう", reading: "부도" },
  { shop: "super", keys: ["라면", "봉지라면"], ja: "袋麺", reading: "후쿠로멘" },
  { shop: "super", keys: ["우동", "우동면"], ja: "うどん", reading: "우동" },
  { shop: "super", keys: ["소면"], ja: "そうめん", reading: "소멘" },
  { shop: "super", keys: ["파스타", "파스타면", "스파게티"], ja: "パスタ", reading: "파스타" },
  { shop: "super", keys: ["토마토소스", "파스타소스"], ja: "パスタソース", reading: "파스타 소스" },
  { shop: "super", keys: ["마요네즈"], ja: "マヨネーズ", reading: "마요네즈" },
  { shop: "super", keys: ["케첩"], ja: "ケチャップ", reading: "케챳푸" },
  { shop: "super", keys: ["후추"], ja: "こしょう", reading: "코쇼" },
  { shop: "super", keys: ["올리브유", "올리브오일"], ja: "オリーブオイル", reading: "오리브 오이루" },
  { shop: "super", keys: ["식초"], ja: "酢", reading: "스" },
  { shop: "super", keys: ["맛술", "미림"], ja: "みりん", reading: "미린" },
  { shop: "super", keys: ["요리술"], ja: "料理酒", reading: "료리슈" },
  { shop: "super", keys: ["육수", "다시"], ja: "だしの素", reading: "다시노 모토" },
  { shop: "super", keys: ["밀가루"], ja: "小麦粉", reading: "코무기코" },
  { shop: "super", keys: ["고추장"], ja: "コチュジャン", reading: "코츄장" },
  { shop: "super", keys: ["고춧가루"], ja: "韓国産粉唐辛子", reading: "캉코쿠산 코나토가라시" },
  { shop: "super", keys: ["잼", "딸기잼"], ja: "ジャム", reading: "쟈무" },
  { shop: "super", keys: ["꿀"], ja: "はちみつ", reading: "하치미츠" },
  { shop: "super", keys: ["시리얼", "그래놀라"], ja: "グラノーラ", reading: "구라노라" },
  { shop: "super", keys: ["냉동만두", "만두"], ja: "冷凍餃子", reading: "레이토 교자" },
  { shop: "super", keys: ["아이스크림"], ja: "アイスクリーム", reading: "아이스쿠리무" },
  { shop: "super", keys: ["탄산수"], ja: "炭酸水", reading: "탄산스이" },
  { shop: "super", keys: ["주스", "오렌지주스"], ja: "ジュース", reading: "쥬스" },
  { shop: "super", keys: ["콜라"], ja: "コーラ", reading: "코라" },
  { shop: "super", keys: ["와인"], ja: "ワイン", reading: "와인" },
  { shop: "super", keys: ["사케", "정종"], ja: "日本酒", reading: "니혼슈" },
  { shop: "super", keys: ["하이볼"], ja: "ハイボール", reading: "하이보루" },
  { shop: "super", keys: ["소주"], ja: "焼酎", reading: "쇼추" },
  { shop: "super", keys: ["얼음"], ja: "氷", reading: "코리" },
  { shop: "super", keys: ["반찬"], ja: "お惣菜", reading: "오소자이" },
  { shop: "super", keys: ["도시락"], ja: "お弁当", reading: "오벤토" },
  { shop: "super", keys: ["떡"], ja: "お餅", reading: "오모치" },
  { shop: "gift", keys: ["도쿄바나나", "도쿄 바나나"], ja: "東京ばな奈", reading: "토쿄 바나나" },
  { shop: "gift", keys: ["양갱"], ja: "羊羹", reading: "요캉" },
  { shop: "gift", keys: ["전병", "센베"], ja: "せんべい", reading: "센베" },
  { shop: "gift", keys: ["부채"], ja: "うちわ", reading: "우치와" },
  { shop: "gift", keys: ["손수건"], ja: "ハンカチ", reading: "항카치" },
  { shop: "gift", keys: ["찻잔", "다기"], ja: "湯のみ", reading: "유노미" },
  { shop: "gift", keys: ["녹찻잎", "찻잎"], ja: "茶葉", reading: "차바" },
  { shop: "gift", keys: ["엽서"], ja: "はがき", reading: "하가키" },
  { shop: "gift", keys: ["스티커"], ja: "シール", reading: "시루" },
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
// "귤 1박스"·"라면 한 봉지" 의 세는 말은 물건이 아님 ('박스 2개' 의 박스는 물건)
const COUNT = /(?:\d+|(?<![가-힣])(?:한|두|세|네))\s*(?:박스|봉지?|팩|병|캔|통|개|줄)(?![가-힣])/g;
function find(raw: string) {
  const text = raw.replace(COUNT, " ").trim() || raw;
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

/** 찾기에서 — 치는 중인 말("감기")로도. 목록에 적지 않아도 일본어 이름을 바로 */
export function buyHits(query: string, max = 4): (BuyWord & { ko: string })[] {
  const q = query.trim().replace(/\s+/g, " ");
  if (!q) return [];
  const out = new Map<string, BuyWord & { ko: string }>();
  const add = (ko: string, w: Word) => out.has(w.ja) || out.set(w.ja, { ko, ja: w.ja, reading: w.reading });
  const tight = q.replace(/ /g, "");
  const at = (n: (k: string) => boolean) => FLAT.forEach(({ k, w }) => n(k.replace(/ /g, "")) && add(k, w));
  at((k) => k === tight);
  // 한 글자는 딱 그것만 — '물'에 물티슈·물안경까지 나오지 않게
  if (tight.length >= 2) {
    at((k) => k.startsWith(tight));
    at((k) => k.includes(tight));
  }
  const hit = out.size === 0 && tight.length >= 2 ? find(q) : undefined;
  if (hit) add(q, hit);
  return [...out.values()].slice(0, max);
}

/** 점원에게 — "○○はありますか？" */
export function askFor(w: BuyWord): { local: string; reading: string } {
  return { local: `${w.ja}はありますか？`, reading: w.reading ? `${w.reading}와 아리마스카?` : "~와 아리마스카? (있나요?)" };
}
