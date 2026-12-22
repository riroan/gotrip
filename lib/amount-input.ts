// 금액 칸 — "1200+350" 처럼 계산식을 그대로 받고, 일본 세전(税抜) 가격은 세금을 얹어 줌.
// 영수증 두 장을 합치거나 '税抜 1,980円' 을 보고 암산하던 걸 칸 안에서.

/** 입력 정리 — 숫자·쉼표·소수점·사칙 기호만 (전각 숫자는 반각으로) */
export function cleanAmount(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[xX*]/g, "×")
    .replace(/\//g, "÷")
    .replace(/[−–]/g, "-")
    .replace(/[^\d.,+\-×÷]/g, "");
}

/** 식의 값. 끝에 기호만 남은 '1200+' 는 1200 으로, 숫자가 아니면 NaN */
export function parseAmount(raw: string): number {
  const s = cleanAmount(raw).replace(/,/g, "").replace(/[+\-×÷]+$/, "");
  if (!s) return NaN;
  const tokens = s.match(/\d*\.?\d+|\d+\.|[+\-×÷]/g);
  if (!tokens || tokens.join("") !== s) return NaN;
  // 곱셈·나눗셈 먼저, 더하기·빼기는 나중 (값 하나씩 모아 마지막에 합)
  const sums: number[] = [];
  let op = "+";
  let expectNumber = true;
  for (const t of tokens) {
    const isOp = /^[+\-×÷]$/.test(t);
    if (isOp === expectNumber) return NaN; // 기호가 연달아 오거나 앞에 온 것
    if (isOp) op = t;
    else {
      const n = Number(t);
      if (op === "+") sums.push(n);
      else if (op === "-") sums.push(-n);
      else if (op === "×") sums.push(sums.pop()! * n);
      else sums.push(sums.pop()! / n);
    }
    expectNumber = !expectNumber;
  }
  const v = sums.reduce((a, b) => a + b, 0);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN;
}

/** 계산식인지 (결과를 따로 보여 줄지) */
export const isExpression = (raw: string) => /\d[+\-×÷]/.test(cleanAmount(raw));

// 일본 소비세 — 1엔 미만은 버림(가게 대부분). 부동소수점 오차로 1엔 모자라지 않게 정수로 계산.
export function withTax(amount: number, ratePct: number): number {
  return Math.floor((Math.round(amount) * (100 + ratePct)) / 100);
}
