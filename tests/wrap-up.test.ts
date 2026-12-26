import { describe, it } from "node:test";
import { expect } from "./expect";
import { sameAs, withOwnTodos, wrapUpItems } from "@/lib/wrap-up";

describe("떠나기 전 할 일에 직접 적은 준비물", () => {
  const c = (id: number, text: string, extra = {}) => ({ id, text, category: null as string | null, done: false, ...extra });
  const base = wrapUpItems("Asia/Tokyo", 0);
  it("안 끝난 것만 앞에, 살 것은 빼고, 겹치는 기본 항목은 한 번만", () => {
    const list = withOwnTodos(base, [c(1, "KE724 온라인 체크인"), c(2, "이코카 잔액 환불하기"), c(3, "여권", { done: true }), c(4, "계란", { category: "buy" })]);
    expect(list.slice(0, 2).map((x) => x.own)).toEqual([1, 2]);
    expect(list.map((x) => x.id).filter((x) => x === "checkin" || x === "ic")).toEqual([]);
    expect(list.length).toBe(base.length);
  });
  it("직접 적은 게 많으면 셋 다음에 기본 항목", () => {
    const list = withOwnTodos(base, [1, 2, 3, 4, 5].map((i) => c(i, `짐 ${i}`)));
    expect(list.slice(0, 4).map((x) => x.own != null)).toEqual([true, true, true, false]);
    expect(list.slice(-2).map((x) => x.own)).toEqual([4, 5]);
  });
  it("예전에 끝낸 것·숙소 체크인은 기본 항목을 안 가림", () => {
    expect(withOwnTodos(base, [c(1, "온라인 체크인", { done: true })])).toEqual(base);
    expect(sameAs("숙소 체크인 안내 저장")).toEqual([]);
    expect(sameAs("KE724 온라인 체크인")).toEqual(["checkin"]);
    expect(sameAs("인천공항 유심 택배 수령")).toEqual([]);
  });
  it("없으면 그대로", () => expect(withOwnTodos(base, [])).toEqual(base));
});
