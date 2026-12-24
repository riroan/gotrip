import { describe, it } from "node:test";
import { expect } from "./expect";
import { bookingEventsOn } from "@/lib/booking-time";
import { stayGaps } from "@/lib/stay-gaps";
import { restoreItems } from "@/lib/trip-layout";

const day = (id: number, ids: number[]) => ({ id, items: ids.map((id, order) => ({ id, order })) });
const shape = (days: ReturnType<typeof day>[]) => days.map((d) => d.items.map((it) => it.id));

describe("restoreItems — 되돌리기", () => {
  const before = [day(1, [11, 12, 13]), day(2, [21]), day(3, [])];
  it("연달아 두 곳을 옮기고 첫 번째만 되돌리면 두 번째는 옮긴 채로", () => {
    // 11 을 2일로, 12 를 3일로 옮긴 뒤 11 되돌리기
    const now = [day(1, [13]), day(2, [21, 11]), day(3, [12])];
    expect(shape(restoreItems(now, [before[0], before[1]], new Set([11])))).toEqual([[11, 13], [21], [12]]);
    // 같은 날로 옮긴 두 곳 중 하나만
    expect(shape(restoreItems([day(1, [13]), day(2, [21, 11, 12]), day(3, [])], [before[0], before[1]], new Set([12])))).toEqual([[12, 13], [21, 11], []]);
  });
  it("통째로 바꾼 날 — 그 사이 지운 것·새로 넣은 것·또 옮긴 것은 그대로", () => {
    // 1↔2 를 바꾼 뒤 12 를 지우고, 1일에 99 를 넣고, 13 을 3일로 옮김
    const now = [day(1, [21, 99]), day(2, [11]), day(3, [13])];
    expect(shape(restoreItems(now, [before[0], before[1]]))).toEqual([[11, 99], [21], [13]]);
    expect(shape(restoreItems([day(1, [21]), day(2, [11, 12, 13]), day(3, [])], [before[0], before[1]]))).toEqual([[11, 12, 13], [21], []]);
  });
});

describe("야간버스", () => {
  const b = (kind: string, startAt: string, endAt: string) => ({ kind, startAt: `${startAt}:00.000Z`, endAt: `${endAt}:00.000Z`, localTime: true });
  const bus = b("transport", "2026-12-15T22:30", "2026-12-16T06:30");
  const stays = [b("stay", "2026-12-05T15:00", "2026-12-15T10:00"), b("stay", "2026-12-16T15:00", "2026-12-20T10:00")];
  it("다음 날 내리면 도착도 그날 예약에, 같은 날 내리면 출발만", () => {
    expect(bookingEventsOn([bus], "2026-12-16").map((e) => `${e.time} ${e.label}`)).toEqual(["06:30 도착"]);
    expect(bookingEventsOn([b("transport", "2026-12-15T10:00", "2026-12-15T12:30")], "2026-12-15").map((e) => e.label)).toEqual(["출발"]);
  });
  it("버스에서 자는 밤은 숙소가 비어 있어도 됨 — 0시 35분에 내리면 숙소가 필요", () => {
    expect(stayGaps("2026-12-05", "2026-12-20", [...stays, bus])).toEqual([]);
    expect(stayGaps("2026-12-05", "2026-12-20", [...stays, b("flight", "2026-12-15T22:40", "2026-12-16T00:35")]).map((g) => g.from)).toEqual(["2026-12-15"]);
  });
});
