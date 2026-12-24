import { describe, it } from "node:test";
import { expect } from "./expect";
import { QueryClient } from "@tanstack/react-query";
import { delayRest, fillStartTimes } from "@/lib/day-plan";
import { mergeByTime } from "@/lib/time-order";
import { mergeNotes } from "@/lib/merge-notes";
import { fetchTrip, hideUntilSent, tripKey, type TripDetail } from "@/lib/hooks/trip-data/core";
import { sunnySwapTargets } from "@/app/(app)/trips/[id]/plan-view-helpers";

const t = (id: number, startTime: string | null = null, durationMin: number | null = null, visitedAt: string | null = null) => ({ id, startTime, durationMin, visitedAt });

describe("일정 조작 검토", () => {
  it("오늘 시각 채우기는 지금부터, 다녀온 곳은 건너뜀", () => {
    expect([...fillStartTimes([t(1, null, null, "x"), t(2), t(3), t(4)], () => 20, undefined, "15:00")]).toEqual([[2, "15:10"], [3, "16:30"], [4, "17:50"]]);
    // 지난 아침 일정 뒤의 빈 것도 지금부터, 저녁 예약 전까지만
    expect([...fillStartTimes([t(1, "10:00", 60), t(2), t(3, "18:00")], () => 20, undefined, "15:00")]).toEqual([[2, "15:10"]]);
    expect(fillStartTimes([t(1)], () => 20, undefined, "23:58").size).toBe(0);
    // 오늘이 아니면 그대로
    expect(fillStartTimes([t(1, null, null, "x"), t(2)], () => 20).get(1)).toBe("10:00");
  });
  it("늦추기가 예약을 앞지르지 않음", () => {
    const day = [t(1, "17:30"), t(2, "18:30"), t(3, "20:30")];
    const fixed = (id: number) => id === 2;
    const once = delayRest(day, 30, "16:50", fixed);
    expect([...once]).toEqual([[1, "18:00"], [3, "21:00"]]);
    expect([...delayRest([t(1, "18:00"), t(2, "18:30"), t(3, "21:00")], 30, "16:50", fixed)]).toEqual([[3, "21:30"]]);
  });
  it("시각 있는 것을 넣어도 시각 없는 '저녁 뒤 산책'은 저녁 뒤", () => {
    expect(mergeByTime([t(3, "12:00")], [t(1, "18:00"), t(2)]).map((x) => x.id)).toEqual([3, 1, 2]);
  });
  it("지우고 5초 안에 다시 받아도 되살아나지 않음", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ id: 9, expenses: [{ id: 1 }, { id: 2 }] }))) as typeof fetch;
    try {
      const qc = new QueryClient();
      const show = hideUntilSent(9, (x) => ({ ...x, expenses: x.expenses.filter((e) => e.id !== 2) }));
      const ids = async () => (await fetchTrip(qc, 9)).expenses.map((e) => e.id);
      expect(await ids()).toEqual([1]);
      show();
      expect(await ids()).toEqual([1, 2]);
      qc.setQueryData(tripKey(9), {} as TripDetail);
      qc.clear();
    } finally {
      globalThis.fetch = real;
    }
  });
  it("비 오는 날 바꾸기 — 떠나는 날·먼 도시는 안 고름", () => {
    const w = (label: string) => ({ label, max: 10, min: 3 }) as never;
    const days = [28, 29, 30, 31].map((d, i) => ({ id: d, date: `2026-12-${d}`, items: i === 0 ? [{ placeId: 1, visitedAt: null }] : [] }));
    const weather = { "2026-12-28": w("비"), "2026-12-29": w("흐림"), "2026-12-30": w("맑음"), "2026-12-31": w("맑음") };
    const places = new Map([[1, { name: "오사카성 공원" }]]);
    expect(sunnySwapTargets(days, weather, places, 0).get(28)?.id).toBe(30);
    expect(sunnySwapTargets(days, weather, places, 0, (i) => i === 2).get(28)?.id).toBe(31);
    expect(sunnySwapTargets(days, weather, places, 0, (i) => i === 2, (_p, iso) => iso !== "2026-12-31").size).toBe(0);
  });
  it("메모 초안과 그사이 바뀐 메모를 줄로 합침", () => {
    const base = "숙소 주소: 난바\n와이파이: \n메모";
    expect(mergeNotes(base, `${base}\n빨래방 24시간`, "숙소 주소: 난바\n와이파이: abc123\n메모")).toBe("숙소 주소: 난바\n와이파이: abc123\n메모\n빨래방 24시간");
    // 둘 다 고친 줄은 둘 다 남김
    expect(mergeNotes(base, "숙소 주소: 난바\n와이파이: mine\n메모", "숙소 주소: 난바\n와이파이: theirs\n메모")).toBe("숙소 주소: 난바\n와이파이: mine\n와이파이: theirs\n메모");
    // 저쪽에서 지운 줄은 지우고, 내가 지운 줄은 지운 채
    expect(mergeNotes("a\nb\nc", "a\nb\nc\nd", "a\nc")).toBe("a\nc\nd");
    expect(mergeNotes("a\nb\nc", "a\nc", "a\nb\nc\nz")).toBe("a\nc\nz");
    expect(mergeNotes("a", "a\nb", "a")).toBe("a\nb");
    expect(mergeNotes("a", "a", "z")).toBe("z");
  });
});
