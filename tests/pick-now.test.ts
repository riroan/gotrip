import { describe, it } from "node:test";
import { expect } from "./expect";
import { kindOf, nextFixed, pickNow, pickOne } from "@/lib/pick-now";

const place = (id: number, km: number, notes: string | null = null, category = "food") =>
  ({ id, name: `P${id}`, alias: null, address: null, lat: 34 + km * 0.009, lng: 135, category, link: null, notes, googlePlaceId: null }) as never;
const item = (id: number, placeId: number, visited = false, rating: number | null = null) =>
  ({ id, placeId, order: 0, startTime: null, durationMin: null, memo: null, visitedAt: visited ? "2026-12-01T00:00:00Z" : null, rating }) as never;
const day = (iso: string, items: never[] = []) => ({ id: Number(iso.slice(8)), date: `${iso}T00:00:00.000Z`, items }) as never;
const origin = { lat: 34, lng: 135 };
const run = (places: never[], days: never[], wall = "18:00") =>
  pickNow({ places, days, timezone: "Asia/Tokyo" }, { kind: "food", todayIdx: 1, wall, origin });

describe("pickNow", () => {
  it("닫힌 곳은 뒤로, 나머지는 가까운 순", () => {
    // 12/22 는 화요일
    const r = run([place(1, 3), place(2, 1, "휴무: 화"), place(3, 1, "영업시간: 11:00-14:00, 19:00-22:00"), place(4, 2, "영업시간: 11:00-18:40")], [day("2026-12-21"), day("2026-12-22")]);
    expect(r.map((x) => [x.place.id, x.state, x.label])).toEqual([
      [4, "open", "40분 뒤 닫음"],
      [1, "unknown", null],
      [2, "closed", "오늘 쉬는 날"],
      [3, "closed", "19:00 에 열어"],
    ]);
  });
  it("연말연시엔 평소 영업시간을 믿지 않음 — 메모에 적어 둔 곳만 그대로", () => {
    const r = run([place(1, 1, "영업시간: 11:00-22:00"), place(2, 2, "영업시간: 11:00-22:00\n연말연시 정상영업"), place(3, 3)], [day("2026-12-31"), day("2027-01-01")]);
    expect(r.map((x) => [x.place.id, x.state, x.label])).toEqual([[2, "open", "영업 중"], [1, "maybe", "연말연시라 쉴 수 있어"], [3, "maybe", "연말연시라 쉴 수 있어"]]);
  });
  it("오늘 일정·숙소·다른 도시·별로였던 곳은 빼고, 다녀온 기록과 나중 날은 같이", () => {
    const r = run(
      [place(1, 1), place(2, 1), place(3, 1), place(4, 100), place(5, 1, null, "stay"), place(6, 2)],
      [day("2026-12-21", [item(1, 2, true, 2), item(2, 3, true, 5)]), day("2026-12-22", [item(3, 1)]), day("2026-12-23", [item(4, 6)])],
    );
    expect(r.map((x) => [x.place.id, x.times, x.last, x.rating, x.later?.itemId ?? null])).toEqual([[3, 1, 0, 5, null], [6, 0, null, null, 4]]);
  });
  it("가는 동안 닫는 곳은 못 가는 곳으로", () => {
    expect(run([place(1, 5, "영업시간: 11:00-18:20")], [day("2026-12-21"), day("2026-12-22")])[0].label).toBe("가는 동안 닫아");
  });
  it("새벽엔 어제 저녁부터 하는 곳이 열려 있음", () => {
    const bar = place(1, 1, "영업시간: 18:00-02:00\n휴무: 월");
    const st = (a: string, b: string) => run([bar], [day(a), day(b)], "00:30").map((x) => [x.state, x.label])[0];
    expect(st("2026-12-21", "2026-12-22")).toEqual(["closed", "지금 닫힘"]); // 월요일 밤 = 휴무
    expect(st("2026-12-20", "2026-12-21")).toEqual(["open", "영업 중"]); // 일요일 밤 영업
    expect(run([place(2, 1, "영업시간: 00:00-24:00")], [day("2026-12-21"), day("2026-12-22")], "00:30")[0].state).toBe("open");
  });
  it("골라 주기는 방금 고른 곳과 닫힌 곳을 뺌", () => {
    const r = run([place(1, 1), place(2, 2), place(3, 3, "휴무: 화")], [day("2026-12-21"), day("2026-12-22")]);
    expect(pickOne(r, 1, () => 0)?.place.id).toBe(2);
    expect(pickOne(r, 2, () => 0.99)?.place.id).toBe(1);
    expect(pickOne([], null)).toBe(null);
  });
});

describe("nextFixed", () => {
  const b = (kind: string, title: string, startAt: string) => ({ id: 1, kind, title, startAt: `2027-01-08T${startAt}:00.000Z`, endAt: null, localTime: true, location: null, code: null, notes: null });
  const at = (wall: string, list = [b("flight", "KIX → ICN", "17:00"), b("activity", "스시집", "12:00"), b("stay", "호텔", "10:00")]) => nextFixed(list, "2027-01-08", wall);
  it("비행기는 공항에 있을 시각까지, 지난 것·여섯 시간 넘게 남은 것·숙소는 뺌", () => {
    expect(at("11:00")).toEqual({ title: "스시집", what: "예약", time: "12:00", left: 60 });
    expect(at("12:30")).toEqual({ title: "KIX → ICN", what: "공항까지", time: "15:00", left: 150 });
    expect(at("15:10")).toBeNull();
    expect(at("05:00")).toBeNull();
  });
});

it("볼거리에 코인란도리·헬스장·마트는 안 나옴", () => {
  const k = (name: string, category = "etc", alias: string | null = null) => kindOf({ name, category, alias } as never);
  expect(["코인란도리 센타쿠야", "Anytime Fitness なんば", "코쿠민 드럭"].map((n) => k(n))).toEqual([null, null, null]);
  expect(k("라이프 난바점 (LIFE なんば店)", "etc", "동네 마트")).toBe(null);
  expect([k("동네 코인란도리", null as never), k("업무 슈퍼 난바점"), k("동네 슈퍼"), k("スーパー玉出 日本橋店")]).toEqual([null, null, null, null]);
  for (const n of ["슈퍼 타마데", "업무슈퍼 닛폰바시", "業務スーパー 日本橋店", "슈퍼마켓 라이프", "동네 슈퍼 (숙소 앞)", "난바역 로커"]) expect(k(n)).toBe(null);
  for (const n of ["슈퍼 포테이토", "スーパーポテト", "스마트볼 뉴스타", "미도스지 은행나무길", "시청 앞 일루미네이션"]) expect(k(n)).toBe("see");
  expect([k("돈키호테 도톤보리점"), k("슈퍼 닌텐도 월드"), k("시청 앞 공원", "sight"), k("국제시장 마트료시카 가게")]).toEqual(["see", "see", "see", "see"]);
});
