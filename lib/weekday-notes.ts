// 메모 속 요일 규칙 읽기 — 일본 한 달 살기에서 요일로 돌아가는 것들.
// 1) 여행 메모의 "쓰레기 — 타는 쓰레기: 월·목" 줄에서 요일별 배출 일정.
// 한 달 살기 틀(trip-notes)이 이 형식으로 칸을 만들어 둠. 일본은 아침 8시까지 내놓아야 해서
// Today 에 "오늘 아침" / 저녁엔 "내일 아침" 으로 미리 알려 주는 데 씀.
// ponytail: '첫째·셋째 수' 같은 격주 규칙은 매주로 읽음 — 필요해지면 n번째 주 파싱 추가.

const WEEKDAYS: Record<string, number> = {
  일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6,
  日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6,
};

export function weekdaysIn(text: string): number[] {
  // "수요일" 의 '일' 이 일요일로 읽히지 않게 요일·曜日 접미사를 먼저 뗌
  const days = [...text.replace(/요일|曜日/g, "")].map((c) => WEEKDAYS[c]).filter((d) => d !== undefined);
  return [...new Set(days)].sort();
}

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export type GarbageRule = { kind: string; days: number[] };

export function parseGarbage(notes: string | null): GarbageRule[] {
  const rules: GarbageRule[] = [];
  for (const line of notes?.split("\n") ?? []) {
    const m = /^\s*(?:쓰레기|ゴミ|ごみ)\s*[—\-–:]?\s*([^:：]+?)\s*[:：]\s*(.+)$/.exec(line);
    if (!m) continue;
    const days = weekdaysIn(m[2]);
    if (days.length) rules.push({ kind: m[1].trim(), days });
  }
  return rules;
}

// 그 날(YYYY-MM-DD) 내놓는 쓰레기 종류
export function garbageOn(rules: GarbageRule[], date: string): string[] {
  const wd = weekdayOf(date);
  return rules.filter((r) => r.days.includes(wd)).map((r) => r.kind);
}

// 2) 장소 메모의 "휴무: 화" / "월요일 휴무" / "정기휴일: 월·화" / "定休日: 水" — 일본 식당·가게는 요일 휴무가 흔함.
// 키워드가 있는 줄에서 키워드·'공휴일' 을 지운 뒤 요일을 읽음 ('휴무일'·'공휴일' 의 '일' 이 일요일로 읽히지 않게).
// 그 날(YYYY-MM-DD)이 휴무 요일이면 true.
const CLOSED_KEY = /휴무일?|정기\s*휴일|쉬는\s*날|定休日?/;
export function closedOn(notes: string | null, date: string): boolean {
  const line = notes?.split("\n").find((l) => CLOSED_KEY.test(l));
  if (!line) return false;
  const rest = line.replace(new RegExp(CLOSED_KEY, "g"), "").replace(/공휴일|祝日|휴일/g, "");
  return weekdaysIn(rest).includes(weekdayOf(date));
}
