// 날짜·금액 표시 도구(Intl)는 만드는 게 비쌈 — 폰에선 하나에 0.1ms 안팎이라, 경비 목록처럼 수백 번 부르면
// 화면 여는 시간의 상당 부분이 됐음. 설정이 같으면 한 번 만든 걸 다시 씀.
const dates = new Map<string, Intl.DateTimeFormat>();
const numbers = new Map<string, Intl.NumberFormat>();

/** 시간대가 틀리면 Intl 과 똑같이 RangeError */
export function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let f = dates.get(key);
  if (!f) dates.set(key, (f = new Intl.DateTimeFormat(locale, options)));
  return f;
}

export function numberFormat(locale: string, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = locale + JSON.stringify(options);
  let f = numbers.get(key);
  if (!f) numbers.set(key, (f = new Intl.NumberFormat(locale, options)));
  return f;
}
