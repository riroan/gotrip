import { describe, it } from "node:test";
import { expect } from "./expect";
import { FESTIVALS, festivalsIn, festivalsOn, sumoStep } from "@/lib/festivals";

const names = (city: string, iso: string) => festivalsOn(city, iso).map((x) => x.name);
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));

describe("축제·행사 날짜", () => {
  it("지난 해들의 실제 날짜와 맞음", () => {
    for (const [city, name, days] of [
      ["도쿄", "산자 마쓰리", ["2024-05-17", "2024-05-19", "2025-05-16", "2025-05-18"]],
      ["도쿄", "스미다강 불꽃축제", ["2024-07-27", "2025-07-26"]],
      ["도쿄", "고엔지 아와오도리", ["2023-08-26", "2024-08-25", "2025-08-23"]],
      ["도쿄", "도쿄 마라톤", ["2024-03-03", "2025-03-02"]],
      ["도쿄", "스모 대회(도쿄)", ["2024-01-14", "2024-01-28", "2025-05-11", "2025-05-25"]],
      ["도쿄", "가와고에 마쓰리", ["2024-10-19", "2025-10-19"]],
      ["오사카", "스모 대회(오사카)", ["2024-03-10", "2025-03-23"]],
      ["오사카", "기시와다 단지리", ["2024-09-14", "2024-09-15", "2025-09-13"]],
      ["교토", "와카쿠사산 태우기", ["2024-01-27", "2025-01-25"]],
    ] as const)
      for (const d of days) expect([d, name, names(city, d).includes(name)]).toEqual([d, name, true]);
    expect(names("도쿄", "2024-05-20").includes("산자 마쓰리")).toBe(false);
    expect(names("오사카", "2024-09-16").includes("기시와다 단지리")).toBe(false);
  });
  it("여러 날 하는 건 여행과 겹치는 만큼 한 줄로, 묵는 도시 것만", () => {
    const got = festivalsIn(range("2027-03-05", 30), () => "오사카");
    const sumo = got.filter((x) => x.name === "스모 대회(오사카)");
    expect(sumo.map((x) => [x.from, x.to])).toEqual([["2027-03-14", "2027-03-28"]]);
    expect(got.filter((x) => x.name === "도다이지 오미즈토리").map((x) => [x.from, x.to])).toEqual([["2027-03-05", "2027-03-14"]]);
    expect(got.some((x) => x.name === "도쿄 마라톤")).toBe(false);
    expect(festivalsIn(range("2027-03-05", 30), () => null)).toEqual([]);
  });
  it("그해만 하는 겨울 불빛은 발표된 날짜에만", () => {
    expect(names("오사카", "2026-12-24").includes("미도스지 일루미네이션")).toBe(true);
    expect(names("오사카", "2027-01-01").includes("미도스지 일루미네이션")).toBe(false);
    expect(names("오사카", "2027-12-24").includes("미도스지 일루미네이션")).toBe(false);
    const got = festivalsIn(range("2026-12-05", 30), () => "오사카").filter((x) => x.name === "미도스지 일루미네이션");
    expect(got.map((x) => [x.from, x.to])).toEqual([["2026-12-05", "2026-12-31"]]);
  });
  it("달마다 여는 시장은 따로따로", () => {
    const got = festivalsIn(range("2027-03-05", 30), () => "도쿄").filter((x) => x.name === "오에도 골동시장");
    expect(got.map((x) => x.from)).toEqual(["2027-03-07", "2027-03-21"]);
    const tenno = festivalsIn(range("2027-03-05", 30), () => "오사카").filter((x) => x.name === "시텐노지 벼룩시장");
    expect(tenno.map((x) => [x.from, x.to])).toEqual([["2027-03-21", "2027-03-22"]]);
  });
  it("좌표가 일본 안", () => {
    for (const x of FESTIVALS) expect([x.name, x.lat > 30 && x.lat < 46 && x.lng > 128 && x.lng < 146]).toEqual([x.name, true]);
  });
  it("스모를 담았을 때만 표 챙기기 — 개막 35일 전", () => {
    const at = (start: string, end: string, name = "스모 대회(오사카)") => sumoStep([{ name }], start, end).map((s) => s.before);
    expect(at("2027-03-05", "2027-04-03")).toEqual([26]); // 개막 3/14
    expect(at("2027-03-20", "2027-04-03")).toEqual([41]); // 이미 시작한 뒤에 도착
    expect(at("2027-04-05", "2027-04-20")).toEqual([]);
    expect(at("2027-03-05", "2027-04-03", "센소지")).toEqual([]);
  });
});

it("1–2월에 해마다 같은 날 하는 것", () => {
  expect(names("후쿠오카", "2027-01-11").includes("도카에비스 신사 정월 대제")).toBe(true);
  expect(names("교토", "2027-01-08")).toContain("교토 에비스 신사 도카에비스");
  expect(names("도쿄", "2027-01-25")).toContain("가메이도 텐진 우소카에");
  expect([names("도쿄", "2027-02-07"), names("도쿄", "2027-02-08"), names("도쿄", "2027-03-08"), names("도쿄", "2027-03-09")].map((n) => n.includes("유시마 텐진 매화 축제"))).toEqual([false, true, true, false]);
});
