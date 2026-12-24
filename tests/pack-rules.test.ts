import { describe, it } from "node:test";
import { expect } from "./expect";
import { suggestedChecklist } from "@/lib/checklist-suggest";
import { bringHomeRule, packRule } from "@/lib/pack-rules";

describe("짐 규정", () => {
  it("이름에 든 낱말로 찾음", () => {
    expect(packRule("충전기·보조배터리", "Asia/Tokyo")?.includes("지니고 타")).toBe(true);
    expect(packRule("보조 배터리 2개", "Asia/Bangkok")?.includes("지니고 타")).toBe(true);
    expect(packRule("eSIM·유심", "Asia/Tokyo")?.includes("설치")).toBe(true);
    expect(packRule("양말", "Asia/Tokyo")).toBe(null);
    expect(packRule("미술관 표", "Asia/Tokyo")).toBe(null);
  });
  it("일본 규정은 일본 갈 때만", () => {
    expect(packRule("육포", "Asia/Tokyo")?.includes("못 가져가")).toBe(true);
    expect(packRule("육포", "Asia/Taipei")).toBe(null);
  });
  it("추천 준비물 대부분엔 안 붙음 — 줄마다 안내가 달리지 않게", () => {
    const list = suggestedChecklist("Asia/Tokyo", 30, [3, 4]);
    expect(list.filter((t) => packRule(t, "Asia/Tokyo")).length <= list.length / 3).toBe(true);
  });
  it("살 것 — 한국에 못 가져가는 것만, 평소 장보기엔 안 붙음", () => {
    const jp = (t: string) => bringHomeRule(t, "Asia/Tokyo");
    expect(["이브", "EVE 진통제", "파브론 골드", "육포", "고형 카레", "컵라면", "곤약젤리", "위스키"].filter((t) => !jp(t)).length).toBe(0);
    expect(["우유", "계란", "귤", "돼지고기", "햄버거", "시세이도 eveready", "미술관 엽서", "킷캣 지역 한정", "안약"].filter((t) => jp(t))).toEqual([]);
    // 글자만 같은 것
    expect(["크리스마스 이브 케이크", "드라이브용 간식", "이브이 인형", "이브생로랑 립", "햄스터 인형", "와인잔", "와인 오프너", "사케동 재료", "카레 접시", "라면 그릇", "하루루루 과자"].filter((t) => jp(t))).toEqual([]);
    expect(["이브 퀵", "이브A", "이브 2통", "루루 골드", "생햄", "햄 선물세트", "사케 한 병", "카레"].filter((t) => !jp(t))).toEqual([]);
    expect(bringHomeRule("육포", "Asia/Taipei")).toBe(null);
  });
});
