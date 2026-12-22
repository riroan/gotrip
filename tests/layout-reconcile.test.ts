import { describe, it } from "node:test";
import { expect } from "./expect";
import { reconcileLayout, sanitizeLayout, type LayoutTx } from "@/lib/layout-reconcile";

type Row = {
  id: number;
  dayId: number;
  placeId: number;
  order: number;
  startTime: string | null;
  memo: string | null;
};

// unique(dayId, order) 를 매 쓰기마다 검사하는 가짜 트랜잭션.
function fakeTx(rows: Row[]): LayoutTx {
  let nextId = 1000;
  const assertUnique = () => {
    const seen = new Set<string>();
    for (const r of rows) {
      const k = `${r.dayId}:${r.order}`;
      if (seen.has(k)) throw new Error(`unique violation ${k}`);
      seen.add(k);
    }
  };
  return {
    dayItem: {
      async findMany({ where }) {
        return rows
          .filter((r) => where.dayId.in.includes(r.dayId))
          .map(({ id, dayId }) => ({ id, dayId }));
      },
      async update({ where, data }) {
        const r = rows.find((x) => x.id === where.id);
        if (!r) throw new Error(`not found ${where.id}`);
        Object.assign(r, data);
        assertUnique();
        return r;
      },
      async create({ data }) {
        const r = { id: nextId++, ...data } as Row;
        rows.push(r);
        assertUnique();
        return r;
      },
    },
  };
}

function setup() {
  const rows: Row[] = [
    { id: 11, dayId: 1, placeId: 1, order: 0, startTime: "09:00", memo: "server memo" },
    { id: 12, dayId: 1, placeId: 2, order: 1, startTime: "11:00", memo: null },
    { id: 13, dayId: 2, placeId: 3, order: 0, startTime: null, memo: null },
    { id: 14, dayId: 2, placeId: 4, order: 1, startTime: "15:00", memo: "added on laptop" },
    { id: 99, dayId: 5, placeId: 9, order: 0, startTime: null, memo: null }, // 다른 Trip
  ];
  const trip = { placeIds: new Set([1, 2, 3, 4, 5]), itemIds: new Set([11, 12, 13, 14]) };
  return { rows, trip, by: (id: number) => rows.find((r) => r.id === id)! };
}

describe("layout reconcile", () => {
  it("reorders within and across days without touching time/memo", async () => {
    const { rows, trip, by } = setup();
    const days = sanitizeLayout(
      {
        days: [
          { dayId: 1, items: [{ id: 12, placeId: 2 }] },
          {
            dayId: 2,
            items: [
              { id: 13, placeId: 3 },
              { id: 11, placeId: 1, startTime: "08:00", memo: "stale memo" },
              { id: 14, placeId: 4 },
            ],
          },
        ],
      },
      trip,
    );
    await reconcileLayout(fakeTx(rows), days);
    expect(by(12)).toMatchObject({ dayId: 1, order: 0 });
    expect(by(11)).toMatchObject({ dayId: 2, order: 1, startTime: "09:00", memo: "server memo" });
    expect(by(14)).toMatchObject({ dayId: 2, order: 2 });
  });

  it("ignores foreign, deleted and duplicate item ids", async () => {
    const { rows, trip, by } = setup();
    const days = sanitizeLayout(
      {
        days: [
          {
            dayId: 1,
            items: [
              { id: 12, placeId: 2 },
              { id: 99, placeId: 9 }, // 남의 항목
              { id: 77, placeId: 1 }, // 삭제된 항목
              { id: 12, placeId: 2 }, // 중복
            ],
          },
        ],
      },
      trip,
    );
    expect(days[0].items).toHaveLength(1);
    await reconcileLayout(fakeTx(rows), days);
    expect(by(99)).toMatchObject({ dayId: 5, order: 0 });
    expect(rows.some((r) => r.id === 77)).toBe(false);
  });

  it("keeps items missing from a stale layout at the end of their day", async () => {
    const { rows, trip, by } = setup();
    // 14 를 모르는 오래된 스냅샷 + 새 장소 추가
    const days = sanitizeLayout(
      {
        days: [
          { dayId: 1, items: [{ id: 11, placeId: 1 }, { id: 12, placeId: 2 }] },
          { dayId: 2, items: [{ id: 13, placeId: 3 }, { tempId: -7, placeId: 5 }] },
        ],
      },
      trip,
    );
    const made = await reconcileLayout(fakeTx(rows), days);
    expect(made).toEqual([{ tempId: -7, id: 1000 }]);
    const created = rows.find((r) => r.placeId === 5);
    expect(created).toMatchObject({ dayId: 2, order: 1 });
    expect(by(14)).toMatchObject({ dayId: 2, order: 2, memo: "added on laptop" });
    expect(rows.every((r) => r.order >= 0)).toBe(true);
  });
});
