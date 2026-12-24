// 그 도시에서 먹어 볼 것 — 장소 추가의 검색 칩(일본어로 찾아야 가게가 잘 나옴)과 가이드 생활 탭.
// ko 는 '이름 — 설명' (제철 먹거리와 같은 모양)
import type { Line } from "@/lib/local-guide";
import { cityOf } from "@/lib/day-title";

export const CITY_FOOD: Record<string, Line[]> = {
  도쿄: [
    { local: "もんじゃ焼き", reading: "몬자야키", ko: "몬자야키 — 철판에 묽게 부쳐 작은 주걱으로. 쓰키시마가 유명해" },
    { local: "つけ麺", reading: "츠케멘", ko: "쓰케멘 — 진한 국물에 찍어 먹는 라멘" },
    { local: "江戸前寿司", reading: "에도마에즈시", ko: "에도마에 스시 — 점심 세트가 저녁보다 훨씬 싸" },
    { local: "天丼", reading: "텐동", ko: "텐동 — 튀김 덮밥. 아사쿠사에 오래된 집이 많아" },
    { local: "深川めし", reading: "후카가와메시", ko: "후카가와메시 — 바지락 밥. 기요스미시라카와·몬젠나카초" },
    { local: "カツカレー", reading: "카츠카레", ko: "카쓰 카레 — 진보초·간다가 카레 동네" },
    { local: "どら焼き", reading: "도라야키", ko: "도라야키 — 팥빵. 인기 집은 오전에 다 팔려" },
  ],
  오사카: [
    { local: "たこ焼き", reading: "타코야키", ko: "다코야키 — 속이 묽고 뜨거워, 한 개씩 쪼개서" },
    { local: "お好み焼き", reading: "오코노미야키", ko: "오코노미야키 — 반죽에 다 섞어 부치는 오사카식" },
    { local: "串カツ", reading: "쿠시카츠", ko: "구시카쓰 — 꼬치튀김. 같이 쓰는 소스는 한 번만 찍기" },
    { local: "きつねうどん", reading: "키츠네우동", ko: "기쓰네 우동 — 달게 졸인 유부, 맑은 국물" },
    { local: "かすうどん", reading: "카스우동", ko: "가스 우동 — 바싹 튀긴 곱창 조각이 든 우동" },
    { local: "イカ焼き", reading: "이카야키", ko: "이카야키 — 오징어 넣어 눌러 구운 얇은 전" },
    { local: "豚まん", reading: "부타만", ko: "부타만 — 돼지고기 찐빵. 역 매점에서 바로" },
    { local: "ホルモン焼き", reading: "호루몬야키", ko: "곱창구이 — 쓰루하시·신세카이" },
  ],
  교토: [
    { local: "湯豆腐", reading: "유도후", ko: "유도후 — 두부 전골. 난젠지·아라시야마 쪽" },
    { local: "おばんざい", reading: "오반자이", ko: "오반자이 — 교토 집반찬 여러 가지, 점심 세트로" },
    { local: "にしんそば", reading: "니신소바", ko: "니신 소바 — 달게 조린 청어를 올린 메밀국수" },
    { local: "抹茶パフェ", reading: "맛차 파훼", ko: "말차 파르페 — 기온·우지. 주말엔 줄이 길어" },
    { local: "京漬物", reading: "쿄츠케모노", ko: "교토 절임 — 니시키 시장. 국물이 있으면 비행기는 부치는 짐으로" },
    { local: "鯖寿司", reading: "사바즈시", ko: "고등어 초밥 — 두툼하게 눌러 만든 것, 포장도 돼" },
    { local: "京都ラーメン", reading: "쿄토 라멘", ko: "교토 라멘 — 의외로 진한 닭 국물. 이치조지에 모여 있어" },
  ],
  후쿠오카: [
    { local: "博多ラーメン", reading: "하카타 라멘", ko: "하카타 라멘 — 돼지뼈 국물에 가는 면. 면만 더는 '카에다마(替え玉)'" },
    { local: "もつ鍋", reading: "모츠나베", ko: "모쓰나베 — 곱창 전골. 보통 2인분부터" },
    { local: "水炊き", reading: "미즈타키", ko: "미즈타키 — 닭 백숙 전골, 국물부터 한 잔" },
    { local: "明太子", reading: "멘타이코", ko: "명란 — 명란 덮밥·명란 바게트. 사 갈 땐 냉장 포장" },
    { local: "ごまさば", reading: "고마사바", ko: "고마사바 — 참깨 간장에 무친 고등어회" },
    { local: "博多うどん", reading: "하카타 우동", ko: "하카타 우동 — 부드러운 면에 우엉튀김(ごぼう天)" },
    { local: "一口餃子", reading: "히토쿠치 교자", ko: "한입 교자 — 작아서 두 판도 금방" },
  ],
  삿포로: [
    { local: "味噌ラーメン", reading: "미소 라멘", ko: "미소 라멘 — 삿포로가 원조. 버터·옥수수는 추가" },
    { local: "ジンギスカン", reading: "징기스칸", ko: "징기스칸 — 양고기 철판구이. 옷에 냄새가 배니까 겉옷은 봉투에" },
    { local: "スープカレー", reading: "스푸카레", ko: "수프 카레 — 큰 채소와 닭다리. 맵기를 숫자로 골라" },
    { local: "海鮮丼", reading: "카이센동", ko: "해산물 덮밥 — 니조 시장·장외시장은 아침부터" },
    { local: "ザンギ", reading: "잔기", ko: "잔기 — 간이 진한 홋카이도식 닭튀김" },
    { local: "シメパフェ", reading: "시메 파훼", ko: "시메 파르페 — 술 마신 뒤 먹는 밤 파르페" },
    { local: "回転寿司", reading: "카이텐즈시", ko: "회전초밥 — 싸고 신선해. 저녁엔 번호표부터" },
  ],
  나고야: [
    { local: "ひつまぶし", reading: "히츠마부시", ko: "히쓰마부시 — 장어 덮밥을 그냥·고명·차에 말아 세 번" },
    { local: "味噌カツ", reading: "미소카츠", ko: "미소카쓰 — 진한 된장 소스 돈가스" },
    { local: "手羽先", reading: "테바사키", ko: "데바사키 — 후추 맛 닭날개 튀김" },
    { local: "味噌煮込みうどん", reading: "미소니코미 우동", ko: "된장 우동 — 뚝배기에, 면이 아주 단단해" },
    { local: "台湾ラーメン", reading: "타이완 라멘", ko: "타이완 라멘 — 이름과 달리 나고야 음식, 많이 매워" },
    { local: "きしめん", reading: "키시멘", ko: "기시멘 — 납작한 우동. 역 승강장에서도 팔아" },
    { local: "モーニング", reading: "모닝구", ko: "모닝 — 아침 커피를 시키면 토스트가 딸려 와" },
  ],
  나하: [
    { local: "沖縄そば", reading: "오키나와 소바", ko: "오키나와 소바 — 밀가루 면에 돼지갈비나 삼겹살" },
    { local: "ゴーヤーチャンプルー", reading: "고야 찬푸루", ko: "고야 찬푸루 — 여주·두부·달걀 볶음" },
    { local: "タコライス", reading: "타코라이스", ko: "타코라이스 — 타코 재료를 밥 위에" },
    { local: "ラフテー", reading: "라후테", ko: "라후테 — 흑설탕에 졸인 통삼겹" },
    { local: "海ぶどう", reading: "우미부도", ko: "바다포도 — 톡톡 터지는 해초. 냉장고에 넣으면 쪼그라들어" },
    { local: "ブルーシール", reading: "부루시루", ko: "블루씰 — 오키나와 아이스크림, 자색고구마 맛" },
  ],
};

export const foodName = (l: Line) => l.ko.split(" — ")[0];

type Pt = { lat: number | null; lng: number | null };

/** 어느 도시 먹거리를 보여 줄지 — 그날 동선의 도시, 없으면 여행 이름, 장소가 제일 많은 도시 */
export function foodCityOf(title: string, places: Pt[], center?: { lat: number; lng: number } | null): string | null {
  const here = center ? cityOf(center) : null;
  if (here) return CITY_FOOD[here] ? here : null; // 히로시마에 간 날 오사카 먹거리를 보여 주지 않게
  const named = Object.keys(CITY_FOOD).find((c) => title.includes(c)) ?? (/오키나와/.test(title) ? "나하" : null);
  if (named) return named;
  const n = new Map<string, number>();
  for (const p of places) {
    const c = cityOf(p);
    if (c && CITY_FOOD[c]) n.set(c, (n.get(c) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
