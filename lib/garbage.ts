// 일본 쓰레기 분류 찾기 — "우산은 어디에?" 흔한 분류만. 동네·건물마다 달라서 늘 안내문이 먼저.
// 여행 메모의 수거 요일(weekday-notes 의 "쓰레기 — 캔·병·페트: 수")과 이어서 다음 내놓는 날까지.
import { stayHomeOn } from "@/lib/day-hops";
import { garbageOn, type GarbageRule } from "@/lib/weekday-notes";

export type GarbageKind = "burn" | "nonburn" | "can" | "plastic" | "paper" | "cloth" | "large" | "box";

export const GARBAGE_KINDS: Record<GarbageKind, { ko: string; ja: string; rule: RegExp | null }> = {
  burn: { ko: "타는 쓰레기", ja: "燃えるごみ・普通ごみ", rule: /타는|가연|일반|보통|燃える|燃やす|可燃|普通/ },
  nonburn: { ko: "안 타는 쓰레기", ja: "燃えないごみ・不燃ごみ", rule: /안\s*타는|불연|燃えない|燃やさない|不燃/ },
  can: { ko: "캔·병·페트", ja: "資源ごみ（缶・びん・ペットボトル）", rule: /캔|병|페트|자원|재활용|缶|瓶|びん|ペット|資源/ },
  plastic: { ko: "플라스틱 포장", ja: "プラスチック製容器包装", rule: /플라|비닐|プラ/ },
  paper: { ko: "종이류", ja: "古紙", rule: /종이|박스|상자|신문|古紙|段ボール/ },
  cloth: { ko: "헌 옷", ja: "衣類・古布", rule: /옷|의류|衣類|古布|古着/ },
  large: { ko: "대형 쓰레기", ja: "粗大ごみ", rule: null },
  box: { ko: "가게·구청 회수함", ja: "回収ボックス", rule: null },
};

/** osaka: 오사카시에서 다른 것만 (품목별 수거 구분표 2026) */
export type GarbageItem = { name: string; also?: string; kind: GarbageKind; how?: string; osaka?: { kind?: GarbageKind; how?: string } };

export const GARBAGE_ITEMS: GarbageItem[] = [
  { name: "페트병", also: "생수병 음료수병", kind: "can", how: "뚜껑·라벨은 떼서 플라스틱으로, 병은 헹궈서" },
  { name: "페트병 뚜껑·라벨", kind: "plastic" },
  { name: "캔", also: "맥주캔 통조림 참치캔", kind: "can", how: "헹궈서" },
  { name: "유리병", also: "술병 와인병 소스병", kind: "can", how: "뚜껑 떼고 헹궈서" },
  { name: "음식물", also: "음식 남은 밥 과일 껍질 뼈 커피 찌꺼기", kind: "burn", how: "따로 안 걷어 — 물기를 꼭 짜서" },
  { name: "튀김 기름", also: "식용유 폐유", kind: "burn", how: "하수구에 붓지 말고 키친타월에 적시거나 굳히는 가루(固める)로" },
  { name: "도시락 용기", also: "컵라면 플라스틱 용기 배달 요구르트 푸딩", kind: "plastic", how: "헹궈서. 기름때가 안 지면 타는 쓰레기" },
  { name: "비닐봉지·과자 봉지", also: "비닐 랩 포장지 뽁뽁이", kind: "plastic", how: "음식이 묻었으면 타는 쓰레기" },
  { name: "스티로폼 접시", also: "고기 트레이 스티로폼", kind: "plastic", how: "헹궈서 — 마트 입구 회수함에 넣어도 돼" },
  { name: "우유팩", also: "종이팩 주스팩", kind: "paper", how: "헹궈서 펼쳐 말리기 — 마트 회수함도 있어. 안이 은색이면 타는 쓰레기" },
  { name: "택배 상자", also: "골판지 박스 종이상자", kind: "paper", how: "테이프·송장 떼고 펼쳐서 끈으로 묶기" },
  { name: "신문·잡지·책", also: "전단지 노트", kind: "paper", how: "끈으로 묶기" },
  { name: "영수증·코팅 종이", also: "사진 스티커 종이컵", kind: "burn" },
  { name: "피자 상자", also: "기름 묻은 종이", kind: "burn", how: "기름이 묻은 종이는 재활용이 안 돼" },
  { name: "휴지·기저귀·생리대", also: "물티슈 마스크 면봉", kind: "burn" },
  { name: "나무젓가락·꼬치", also: "이쑤시개", kind: "burn", how: "꼬치는 끝을 부러뜨리거나 종이에 싸서" },
  { name: "담배꽁초", also: "재떨이", kind: "burn", how: "물에 적셔 완전히 끈 뒤" },
  { name: "옷·수건", also: "양말 속옷 티셔츠 바지", kind: "cloth", how: "깨끗하면 헌 옷으로, 더러우면 타는 쓰레기" },
  { name: "신발·가방", also: "운동화 구두 지갑", kind: "burn", how: "안 타는 쓰레기로 받는 동네도 있어", osaka: { how: "가죽·천·고무 다 — 30cm 를 넘으면 대형" } },
  { name: "우산", also: "비닐우산 양산", kind: "nonburn", how: "길어서 대형으로 받는 동네도 있어", osaka: { how: "봉투에 꽂고 겉에 '不用品'(버리는 물건) 이라고 적기. 1m 가 넘으면 대형" } },
  { name: "깨진 유리·그릇", also: "컵 접시 도자기 거울", kind: "nonburn", how: "신문지에 싸고 겉에 'キケン'(위험) 이라고 적기" },
  { name: "칼·가위·면도날", also: "면도기 바늘", kind: "nonburn", how: "두꺼운 종이로 감싸고 'キケン' 적기" },
  { name: "냄비·프라이팬", also: "주전자", kind: "nonburn", how: "한 변이 30cm 를 넘으면 대형으로 치는 곳이 많아", osaka: { kind: "can", how: "30cm 까지 — 넘으면 대형, 법랑 냄비는 보통 쓰레기" } },
  { name: "전구·형광등", also: "led 램프", kind: "nonburn", how: "산 상자에 넣어서. 형광등은 따로 걷는 동네가 많아", osaka: { how: "산 상자에 넣어서. 형광등은 구청·마트 회수함으로" } },
  { name: "건전지", also: "배터리 aa aaa", kind: "box", how: "가전매장·구청 회수함. 따로 걷는 요일이 있는 동네도 있어" },
  { name: "보조배터리·충전지", also: "리튬 배터리 전자담배 무선이어폰", kind: "box", how: "불이 나니 쓰레기봉투에 절대 넣지 않기 — 가전매장(빅카메라 등) 회수함이나 구청에 묻기" },
  { name: "스프레이 캔·부탄가스", also: "헤어스프레이 살충제 가스통", kind: "can", how: "끝까지 쓰고 다른 쓰레기와 다른 봉투에. 구멍을 뚫을지는 동네마다 반대라 안내문 확인" },
  { name: "라이터", kind: "nonburn", how: "가스를 다 쓰고 따로 봉투에 — 동네마다 달라", osaka: { how: "가스를 끝까지 다 쓰고 나서" } },
  { name: "화장품·샴푸 통", also: "로션 치약 튜브 린스 세제통", kind: "plastic", how: "펌프는 떼고 헹궈서. 유리병은 안 타는 쓰레기인 곳도 있어" },
  { name: "핫팩", also: "카이로 손난로", kind: "nonburn", how: "타는 쓰레기로 받는 동네도 있어", osaka: {} },
  { name: "칫솔·플라스틱 물건", also: "옷걸이 장난감 바가지 반찬통 cd", kind: "burn", how: "포장이 아닌 플라스틱 — 동네에 따라 플라스틱·안 타는 쓰레기", osaka: { kind: "plastic", how: "전부 플라스틱이면 포장과 같은 봉투에 — 쇠가 섞였거나 5mm 넘게 두꺼우면 보통 쓰레기" } },
  { name: "알루미늄 호일", also: "은박지", kind: "burn", how: "안 타는 쓰레기로 받는 동네도 있어", osaka: { kind: "can", how: "음식을 닦아 내고" } },
  { name: "약", also: "알약 물약 연고", kind: "burn", how: "변기·하수구에 버리지 않기" },
  { name: "휴대폰·충전기·소형 가전", also: "노트북 케이블 이어폰 드라이기 태블릿", kind: "box", how: "구청·가전매장의 소형 가전(小型家電) 회수함. 개인정보는 지우고" },
  { name: "캐리어", also: "여행 가방 트렁크", kind: "large", how: "신청하고 편의점에서 처리권 스티커를 사서 붙이기 — 새 캐리어를 사는 가게가 받아 주기도 해" },
  { name: "이불·매트리스·가구", also: "의자 책상 담요 자전거 선풍기", kind: "large", how: "전화·인터넷으로 신청하고 처리권 스티커를 붙여 정해진 날에. 떠나기 2주 전엔 신청" },
  { name: "TV·냉장고·세탁기·에어컨", also: "텔레비전 가전 건조기", kind: "box", how: "구청에서 안 걷어 — 산 가게나 전문 업체에 돈을 내고 맡겨" },
];

/** 오사카시는 '안 타는 쓰레기' 가 따로 없음 — 자원·플라스틱·종이·옷이 아니면 다 보통 쓰레기(普通ごみ) */
export const isOsaka = (city?: string | null) => city === "오사카";

type Spot = { lat: number | null; lng: number | null; address?: string | null };
/** 오사카시 안인지 — 히가시오사카·스이타·사카이는 분류가 또 달라. 주소에 시 이름이 있으면 그걸로, 없으면 시내 가운데 네모 */
const inOsakaCity = (p: Spot) => {
  const a = p.address ?? "";
  if (/(?<!東)大阪市|(?<!히가시\s?|동)오사카시|(?:Ward|-ku), Osaka/.test(a)) return true;
  if (/市|[가-힣]시(?:\s|$)|, Osaka/.test(a)) return false;
  return p.lat != null && p.lng != null && p.lat > 34.6 && p.lat < 34.745 && p.lng > 135.43 && p.lng < 135.555;
};
/** 숙소들이 모두 오사카 시내인지 — 숙소를 모르면 여행 이름으로 */
export const osakaStays = (title: string, stays: Spot[]): string | null =>
  (stays.length > 0 ? stays.every(inOsakaCity) : title.includes("오사카")) ? "오사카" : null;

/** 그 밤 묵는 곳의 분류 도시 — 숙소 위치를 모르면 여행 이름으로. 날을 안 주면 담은 숙소로 */
export function garbageCity(trip: Parameters<typeof stayHomeOn>[0] & { title: string; timezone: string }, iso?: string): string | null {
  if (trip.timezone !== "Asia/Tokyo") return null;
  const home = iso ? stayHomeOn(trip, iso) : undefined;
  const stays = home ? [home] : trip.places.filter((p) => p.category === "stay" && p.lat != null);
  return osakaStays(trip.title, stays);
}

/** 그 도시의 분류 */
export function garbageIn(it: GarbageItem, city?: string | null): { kind: GarbageKind; ko: string; ja: string; how?: string } {
  if (!isOsaka(city)) return { kind: it.kind, ko: GARBAGE_KINDS[it.kind].ko, ja: GARBAGE_KINDS[it.kind].ja, how: it.how };
  const own = it.osaka?.kind ?? it.kind;
  const kind = own === "nonburn" ? "burn" : own;
  const fix = (s?: string) => s?.replaceAll("안 타는 쓰레기인 곳도 있어", "보통 쓰레기야").replaceAll("타는 쓰레기", "보통 쓰레기");
  return {
    kind,
    ko: kind === "burn" ? "보통 쓰레기" : kind === "plastic" ? "플라스틱" : kind === "can" ? "자원 (캔·병·페트)" : GARBAGE_KINDS[kind].ko,
    ja: kind === "burn" ? "普通ごみ" : kind === "plastic" ? "プラスチック資源" : GARBAGE_KINDS[kind].ja,
    how: it.osaka ? it.osaka.how : fix(it.how),
  };
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** 이름이 그걸로 시작 → 이름에 있음 → 다른 이름에 있음 순 */
export function findGarbage(query: string): GarbageItem[] {
  const q = norm(query);
  if (!q) return GARBAGE_ITEMS;
  const rank = (it: GarbageItem) => {
    const n = norm(it.name);
    return n.startsWith(q) ? 0 : n.includes(q) ? 1 : norm(it.also ?? "").includes(q) ? 2 : -1;
  };
  return GARBAGE_ITEMS.map((it) => ({ it, r: rank(it) })).filter((x) => x.r >= 0).sort((a, b) => a.r - b.r).map((x) => x.it);
}

/** 여행 전체 찾기용 — 한 글자는 이름이 딱 그것일 때만 ("약"은 되고 "물"은 물티슈로 안 이어지게) */
export function garbageHits(query: string, max = 3): GarbageItem[] {
  const q = norm(query);
  if (!q) return [];
  if (q.length === 1) return GARBAGE_ITEMS.filter((it) => norm(it.name).split("·").includes(q)).slice(0, max);
  return findGarbage(q).slice(0, max);
}

/** 메모의 규칙 중 이 분류를 걷는 것 */
function rulesFor(rules: GarbageRule[], kind: GarbageKind): GarbageRule[] {
  const re = GARBAGE_KINDS[kind].rule;
  if (!re) return [];
  // "안 타는" 에도 '타는' 이 들어 있음
  return rules.filter((r) => re.test(r.kind) && !(kind === "burn" && GARBAGE_KINDS.nonburn.rule!.test(r.kind)));
}

/** 연말연시(12/31–1/3) — 대부분의 동네가 수거를 쉼. 오사카시는 12/31까지 걷고 1/4에 다시 시작 */
export const noPickup = (date: string, city?: string | null) => (isOsaka(city) ? /-01-0[1-3]$/ : /-(?:12-31|01-0[1-3])$/).test(date);

/** from(YYYY-MM-DD)부터 다음 내놓는 날 — 메모에 그 종류가 없으면 null */
export function nextPickup(rules: GarbageRule[], kind: GarbageKind, from: string, city?: string | null): string | null {
  const mine = rulesFor(rules, kind);
  if (mine.length === 0) return null;
  for (let i = 0; i < 62; i++) {
    const d = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    if (!noPickup(d, city) && garbageOn(mine, d).length > 0) return d;
  }
  return null;
}

/** date 에 내놓는 것 중 end(떠나는 날)까지 다시 안 걷는 종류 — 이번이 마지막 */
export function lastPickups(rules: GarbageRule[], date: string, end: string, city?: string | null): string[] {
  const left = new Set(garbageOn(rules, date));
  for (let t = Date.parse(`${date}T00:00:00Z`) + 86_400_000; t <= Date.parse(`${end}T00:00:00Z`) && left.size > 0; t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (!noPickup(d, city)) for (const k of garbageOn(rules, d)) left.delete(k);
  }
  return [...left];
}
