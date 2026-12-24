import { test } from "node:test";
import { expect } from "./expect";
import { areaNamed, busyAreas } from "@/lib/areas";
import { findPlaces } from "@/lib/trip-search";

test("찾기 칩으로 나온 동네는 눌렀을 때 찾아짐 — 띄어 쓰는 '베이 에어리어'도", () => {
  const p = (id: number, name: string, lat: number, lng: number) => ({ id, name, alias: null, address: null, notes: null, category: "sight", lat, lng });
  const places = [p(1, "가이유칸", 34.6545, 135.429), p(2, "우메다 스카이빌딩", 34.7053, 135.4903)];
  const trip = { places, days: [{ items: [] }] } as never;
  const names = busyAreas(places, 8).map((a) => a.name);
  expect(names.includes("베이 에어리어")).toBe(true);
  for (const n of names) expect(findPlaces(trip, n).length > 0).toBe(true);
  expect(areaNamed("베이에어리어")?.name ?? null).toBe("베이 에어리어");
});
