// 여행 전체 찾기 — 장소·예약·체크리스트·경비·여행 메모·현지 가이드를 한 칸에서.
// 한 달이면 장소 60곳·경비 150건이 다섯 탭에 흩어져 "그거 어디 적었더라"가 제일 오래 걸림.
import type { TripDetail } from "@/lib/hooks/trip-data/core";
import type { LocalGuide, Phrase } from "@/lib/local-guide";
import { areaNamed, inAreas } from "@/lib/areas";
import { alsoWord, type ExtraInfo } from "@/lib/search-extra";
import { CITY_FOOD, foodCityOf } from "@/lib/city-food";
import { soundsLike } from "@/lib/sound-match";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { localDateIn } from "@/lib/hooks/use-trip-local-date";
import { totalsByCurrency } from "@/lib/money";

export type PlaceHit = { placeId: number; title: string; sub: string | null; days: number[]; visited: boolean };
export type BookingHit = { bookingId: number; kind: string; title: string; sub: string | null; booking: TripDetail["bookings"][number] };
export type CheckHit = { checkId: number; text: string; done: boolean; buy: boolean };
export type ExpenseHit = { query: string; title: string; count: number; totals: [string, number][]; lastDate: string };
export type NoteHit = { line: string };
export type DayHit = { idx: number; /** 하루 이름 — 날짜로 찾았고 이름이 없으면 null */ title: string | null; date: string; places: string[] };
export type TripSearchResult = {
  days: DayHit[];
  places: PlaceHit[];
  bookings: BookingHit[];
  checks: CheckHit[];
  expenses: ExpenseHit[];
  notes: NoteHit[];
  phrases: Phrase[];
  infos: ExtraInfo[];
  total: number;
};

const EMPTY: TripSearchResult = { days: [], places: [], bookings: [], checks: [], expenses: [], notes: [], phrases: [], infos: [], total: 0 };

// 띄어쓰기·대소문자·전각 숫자 차이는 같은 글자로 ("금각 사" = "금각사", "１２" = "12")
const norm = (s: string | null | undefined) => (s ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");

/** 찾는 말의 낱말이 모두 들어 있는지 — "교토 라멘" 은 주소가 교토이고 메모가 라멘인 곳도.
 *  names 는 소리로도 ("이치란" = "Ichiran Dotonbori"). 주소·긴 메모·회화는 우연히 맞는 게 많아 글자로만 */
function hasAll(terms: string[], fields: (string | null | undefined)[], names: (string | null | undefined)[] = []): boolean {
  const hay = [...fields, ...names].map(norm).join("\n");
  return terms.every((t) => hay.includes(t) || names.some((f) => soundsLike(t, f)));
}

// 0 이름이 같음 · 1 이름이 그걸로 시작 · 2 이름에 포함 · 3 다른 칸(주소·메모)에만 · -1 없음
function rank(terms: string[], names: (string | null | undefined)[], others: (string | null | undefined)[], sound = false): number {
  const k = terms.join("");
  const ns = names.map(norm).filter(Boolean);
  if (ns.some((n) => n === k)) return 0;
  if (ns.some((n) => n.startsWith(k))) return 1;
  const heard = sound ? names : [];
  if (hasAll(terms, names, heard)) return 2;
  return hasAll(terms, [...names, ...others], heard) ? 3 : -1;
}

type Place = TripDetail["places"][number];
const KIND_WORDS: [RegExp, string][] = [
  [/^(?:맛집|식당|음식점|먹을곳|밥집)$/, "food"],
  [/^(?:카페|커피|디저트)$/, "cafe"],
  [/^(?:볼거리|관광지?|명소|구경)$/, "sight"],
];
const CITY_JA: Record<string, string> = { 도쿄: "東京都", 오사카: "大阪府", 교토: "京都府", 나라: "奈良県", 고베: "神戸市", 히메지: "姫路市", 후쿠오카: "福岡県", 삿포로: "札幌市", 나고야: "名古屋市" };

/** 글자가 아니라 자리·종류로 찾는 말 — "우메다"(주소는 梅田) · "난바 맛집" · "교토 카페". 그런 말이 아니면 null */
function placeWord(term: string, places: Place[]): ((p: Place) => boolean) | null {
  const area = areaNamed(term);
  const ja = CITY_JA[term];
  if (area || ja) {
    const inCity = (p: Place) => (!!area && inAreas(p, [area]) != null) || (!!ja && !!p.address?.includes(ja));
    // 거의 다 있는 도시(오사카 여행의 '오사카')는 골라 주는 게 없음
    return area || places.filter(inCity).length <= places.length * 0.6 ? inCity : null;
  }
  const kind = KIND_WORDS.find(([re]) => re.test(term))?.[1];
  return kind ? (p) => p.category === kind : null;
}

/** 찾은 말이 든 줄만 (긴 메모에서) */
function lineWith(terms: string[], text: string | null | undefined): string | null {
  const lines = (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.find((l) => terms.some((t) => norm(l).includes(t))) ?? null;
}

function byRank<T>(list: T[], r: (t: T) => number, max: number): T[] {
  return list
    .map((v, i) => ({ v, i, r: r(v) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, max)
    .map((x) => x.v);
}

/** 날짜로 찾기 — "12/30"·"12월 30일"·"30일"·"D26"·"26일차"·"내일". 날짜 말이 아니면 null */
export function dayMatcher(query: string, today: string): ((iso: string, idx: number) => boolean) | null {
  const q = norm(query);
  const near = { 어제: -1, 오늘: 0, 내일: 1, 모레: 2 }[q];
  if (near !== undefined) {
    const iso = new Date(Date.parse(`${today}T00:00:00Z`) + near * 86400000).toISOString().slice(0, 10);
    return (d) => d === iso;
  }
  const nth = q.match(/^(?:d|day)-?(\d{1,2})$/) ?? q.match(/^(\d{1,2})일(?:차|째)$/);
  if (nth) return (_, idx) => idx + 1 === Number(nth[1]);
  const md = q.match(/^(?:\d{4}[-./년])?(\d{1,2})[-./월](\d{1,2})일?$/);
  if (md) return (d) => Number(d.slice(5, 7)) === Number(md[1]) && Number(d.slice(8, 10)) === Number(md[2]);
  const only = q.match(/^(\d{1,2})일$/);
  if (only) return (d) => Number(d.slice(8, 10)) === Number(only[1]);
  return null;
}

/** 띄어 쓰는 동네 이름("베이 에어리어")은 한 낱말로 */
const termsOf = (query: string) => query.trim().replace(/베이 에어리어/g, "베이에어리어").split(/\s+/).map(norm).filter(Boolean);

/** 장소만 — 찾기와 '장소 추가' 가 같이 씀 */
export function findPlaces(trip: TripDetail, query: string, max = 8): PlaceHit[] {
  const terms = termsOf(query);
  if (terms.length === 0) return [];
  // 장소 — 같은 장소가 여러 날에 있을 수 있음. 일정에 적은 메모로도.
  const uses = new Map<number, { days: number[]; memos: string[]; visited: boolean }>();
  trip.days.forEach((d, i) =>
    d.items.forEach((it) => {
      const u = uses.get(it.placeId) ?? { days: [], memos: [], visited: false };
      if (!u.days.includes(i + 1)) u.days.push(i + 1);
      if (it.memo) u.memos.push(it.memo);
      if (it.visitedAt) u.visited = true;
      uses.set(it.placeId, u);
    }),
  );
  const words = terms.map((t) => placeWord(t, trip.places));
  return byRank(
    [...trip.places].sort((a, b) => placeLabel(a).length - placeLabel(b).length),
    (p) => {
      const names = [p.alias, p.name];
      const others = [p.address, p.notes, ...(uses.get(p.id)?.memos ?? [])];
      const r = rank(terms, names, others, true);
      if (r >= 0 || !words.some(Boolean)) return r;
      if (!terms.every((t, i) => words[i]?.(p) || hasAll([t], others, names))) return -1;
      return uses.get(p.id)?.visited ? 5 : 4; // 아직 안 가 본 곳 먼저
    },
    // 동네·종류로 찾으면 '거기 뭐 있지' 라서 다 보여 줌
    words.some(Boolean) ? 40 : max,
  ).map((p) => {
    const u = uses.get(p.id);
    const inName = hasAll(terms, [], [p.alias, p.name]);
    // 메모에서 찾았으면 왜 나왔는지 그 줄을
    const memo = inName ? null : lineWith(terms, [p.notes, ...(u?.memos ?? [])].filter(Boolean).join("\n"));
    return { placeId: p.id, title: placeLabel(p), sub: memo ?? placeSubLabel(p), days: u?.days ?? [], visited: !!u?.visited };
  });
}

export function searchTrip(trip: TripDetail, query: string, guide?: LocalGuide | null, max = 8, extras: ExtraInfo[] = []): TripSearchResult {
  const terms = termsOf(query);
  if (terms.length === 0) return EMPTY;

  const places = findPlaces(trip, query, max);

  const bookings = byRank(trip.bookings, (b) => rank(terms, [b.title], [b.code, b.location, b.notes], true), max).map((b) => ({
    bookingId: b.id,
    kind: b.kind,
    title: b.title,
    sub: hasAll(terms, [], [b.title]) ? null : lineWith(terms, [b.code, b.location, b.notes].filter(Boolean).join("\n")),
    booking: b,
  }));

  // 아직 안 한 것 먼저
  const checks = byRank([...trip.checklists].sort((a, b) => Number(a.done) - Number(b.done)), (c) => rank(terms, [c.text], []), max).map(
    (c) => ({ checkId: c.id, text: c.text, done: c.done, buy: c.category === "buy" }),
  );

  // 경비 — 같은 메모는 한 줄로 묶어 몇 번·얼마 ("Suica 충전 얼마 했지?"). 숫자만 치면 그 금액의 기록도.
  const num = /^[\d,.]+$/.test(query.trim()) ? Number(query.trim().replace(/,/g, "")) : NaN;
  const groups = new Map<string, TripDetail["expenses"]>();
  for (const e of trip.expenses) {
    const memo = e.memo?.trim();
    if (memo && hasAll(terms, [], [memo])) groups.set(memo, [...(groups.get(memo) ?? []), e]);
    else if (e.amount === num) groups.set(memo || "메모 없음", [...(groups.get(memo || "메모 없음") ?? []), e]);
  }
  const expenses = [...groups]
    .map(([title, list]) => ({
      // 금액으로 찾았으면 경비 탭에서도 금액으로 걸러야 같은 기록이 나옴
      query: hasAll(terms, [], [title]) ? title : String(num),
      title,
      count: list.length,
      totals: totalsByCurrency(list) as [string, number][],
      lastDate: list.reduce((m, e) => (e.spentOn > m ? e.spentOn : m), list[0].spentOn).slice(0, 10),
    }))
    .sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate))
    .slice(0, 5);

  const notes = (trip.notes ?? "")
    .split("\n")
    .map((l) => l.trim())
    // '와이파이: ' 처럼 아직 안 채운 칸은 빼기
    .filter((l) => l && !/^[^:：]{1,24}[:：]\s*$/.test(l) && hasAll(terms, [l]))
    .slice(0, 5)
    .map((line) => ({ line }));

  // 비슷한 말("이코카" → 교통카드)은 친 말로 찾은 것 뒤에
  const also = alsoWord(query);
  const guideRank = (names: string[], others: (string | undefined)[]) => {
    const r = rank(terms, names, others);
    if (r >= 0 || !also) return r;
    const a = rank([norm(also)], names, others);
    return a >= 0 ? a + 4 : -1;
  };
  const phrases = guide
    ? byRank<Phrase>([...guide.groups.flatMap((g) => g.phrases), ...(guide.read ?? []).flatMap((g) => g.items), ...new Set(Object.values(guide.season ?? {}).flat()), ...(guide.season ? (CITY_FOOD[foodCityOf(trip.title, trip.places) ?? ""] ?? []) : [])], (p) => guideRank([p.ko], [p.local, norm(p.reading).startsWith(terms.join("")) ? p.reading : "", ...(p.replies ?? []).flatMap((r) => [r.ko, r.local])]), 5)
    : [];
  const infos = guide ? byRank<ExtraInfo>([...guide.info, ...extras], (it) => guideRank([it.title], [it.body, it.keys]), 5) : [];

  // 하루 이름 — "가마쿠라 언제 가기로 했지?"
  const onDate = dayMatcher(query, localDateIn(trip.timezone));
  const nameOf = new Map(trip.places.map((p) => [p.id, placeLabel(p)]));
  const days: DayHit[] = trip.days
    .flatMap((d, idx) =>
      (d.title && hasAll(terms, [d.title])) || onDate?.(d.date.slice(0, 10), idx)
        ? [{ idx, title: d.title ?? null, date: d.date, places: d.items.flatMap((it) => nameOf.get(it.placeId) ?? []) }]
        : [],
    )
    .slice(0, max);

  return {
    days,
    places,
    bookings,
    checks,
    expenses,
    notes,
    phrases,
    infos,
    total: days.length + places.length + bookings.length + checks.length + expenses.length + notes.length + phrases.length + infos.length,
  };
}
