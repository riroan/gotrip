// 여행지 공휴일·대형 연휴 — 가게 휴무·붐빔·숙소 요금이 달라지는 날을 Day 에 표시.
// 일본: 내각부 발표 공휴일(대체 휴일 포함). 춘분·추분은 전년 2월 관보 발표 기준 예정일.
// 연말연시(12/29–1/3)·오봉(8/13–16)은 공휴일은 아니지만 휴무·귀성 인파가 많아 함께 안내.
// 대만·태국·베트남: 고정 국경일 + 음력 설(춘절·뗏) 연휴 시즌, 대만 음력 명절(2026–27).

type Holiday = { name: string; kind: "holiday" | "season" };

const JP_HOLIDAYS: Record<string, string> = {
  // 2026
  "2026-01-01": "설날(元日)",
  "2026-01-12": "성인의 날",
  "2026-02-11": "건국기념일",
  "2026-02-23": "일왕 탄생일",
  "2026-03-20": "춘분의 날",
  "2026-04-29": "쇼와의 날",
  "2026-05-03": "헌법기념일",
  "2026-05-04": "녹색의 날",
  "2026-05-05": "어린이날",
  "2026-05-06": "대체 휴일",
  "2026-07-20": "바다의 날",
  "2026-08-11": "산의 날",
  "2026-09-21": "경로의 날",
  "2026-09-22": "국민의 휴일",
  "2026-09-23": "추분의 날",
  "2026-10-12": "스포츠의 날",
  "2026-11-03": "문화의 날",
  "2026-11-23": "근로감사의 날",
  // 2027
  "2027-01-01": "설날(元日)",
  "2027-01-11": "성인의 날",
  "2027-02-11": "건국기념일",
  "2027-02-23": "일왕 탄생일",
  "2027-03-21": "춘분의 날",
  "2027-03-22": "대체 휴일",
  "2027-04-29": "쇼와의 날",
  "2027-05-03": "헌법기념일",
  "2027-05-04": "녹색의 날",
  "2027-05-05": "어린이날",
  "2027-07-19": "바다의 날",
  "2027-08-11": "산의 날",
  "2027-09-20": "경로의 날",
  "2027-09-23": "추분의 날",
  "2027-10-11": "스포츠의 날",
  "2027-11-03": "문화의 날",
  "2027-11-23": "근로감사의 날",
  // 2028 (춘분·추분은 2027년 2월 관보 발표 전이라 예정일)
  "2028-01-01": "설날(元日)",
  "2028-01-10": "성인의 날",
  "2028-02-11": "건국기념일",
  "2028-02-23": "일왕 탄생일",
  "2028-03-20": "춘분의 날",
  "2028-04-29": "쇼와의 날",
  "2028-05-03": "헌법기념일",
  "2028-05-04": "녹색의 날",
  "2028-05-05": "어린이날",
  "2028-07-17": "바다의 날",
  "2028-08-11": "산의 날",
  "2028-09-18": "경로의 날",
  "2028-09-22": "추분의 날",
  "2028-10-09": "스포츠의 날",
  "2028-11-03": "문화의 날",
  "2028-11-23": "근로감사의 날",
};

function jpSeason(md: string): string | null {
  if (md >= "12-29" || md <= "01-03") return "연말연시 — 휴무 많음";
  if (md >= "08-13" && md <= "08-16") return "오봉 연휴 — 이동 붐빔";
  if (md >= "04-29" && md <= "05-05") return "골든위크 — 붐빔·숙소 비쌈";
  // 초·중학교 봄방학(春休み) 한가운데 — 벚꽃과 겹쳐 디즈니·USJ·명소가 가장 붐빔
  if (md >= "03-25" && md <= "04-05") return "봄방학 — 테마파크·명소 붐빔";
  return null;
}

// 대만·태국·베트남 — 해마다 같은 날짜의 국경일 (MM-DD)
const TW_FIXED: Record<string, string> = {
  "01-01": "새해(元旦)",
  "02-28": "평화기념일",
  "04-04": "어린이날",
  "05-01": "노동절",
  "10-10": "국경일(쌍십절)",
  "12-25": "행헌기념일",
};
const TH_FIXED: Record<string, string> = {
  "01-01": "새해",
  "04-06": "짜끄리 왕조 기념일",
  "04-13": "송끄란",
  "04-14": "송끄란",
  "04-15": "송끄란",
  "05-01": "노동절",
  "05-04": "대관식 기념일",
  "06-03": "왕비 탄신일",
  "07-28": "국왕 탄신일",
  "08-12": "왕대비 탄신일(어머니의 날)",
  "10-13": "라마 9세 서거 기념일",
  "10-23": "쭐라롱꼰 대왕 기념일",
  "12-05": "라마 9세 탄신일(아버지의 날)",
  "12-10": "제헌절",
  "12-31": "연말",
};
const VN_FIXED: Record<string, string> = {
  "01-01": "새해",
  "04-30": "남부 해방·통일의 날",
  "05-01": "노동절",
  "09-02": "독립기념일",
};
// 음력 명절 (해마다 바뀜) — 2026–2028
const TW_LUNAR: Record<string, string> = {
  "2026-04-05": "청명절",
  "2026-06-19": "단오절",
  "2026-09-25": "중추절",
  "2027-04-05": "청명절",
  "2027-06-09": "단오절",
  "2027-09-15": "중추절",
  "2028-04-04": "청명절",
  "2028-05-28": "단오절",
  "2028-10-03": "중추절",
};
// 음력 설 당일 — 앞 3일·뒤 4일을 연휴 시즌으로 (공식 휴일 수는 해마다 달라 '시즌'으로 안내)
const LUNAR_NEW_YEAR = ["2026-02-17", "2027-02-06", "2028-01-26"];

function lunarNewYearSeason(date: string, label: string): string | null {
  const t = Date.parse(`${date}T00:00:00Z`);
  for (const d of LUNAR_NEW_YEAR) {
    const diff = (t - Date.parse(`${d}T00:00:00Z`)) / 86_400_000;
    if (diff === 0) return `${label} 당일 — 쉬는 가게 많음`;
    if (diff >= -3 && diff <= 4) return `${label} 연휴 — 휴무·귀성 인파`;
  }
  return null;
}

/** date: YYYY-MM-DD (여행지 날짜) */
export function holidayOn(timezone: string, date: string): Holiday | null {
  const md = date.slice(5);
  if (timezone === "Asia/Taipei") {
    const name = TW_LUNAR[date] ?? TW_FIXED[md];
    if (name) return { name: `공휴일 · ${name}`, kind: "holiday" };
    const s = lunarNewYearSeason(date, "춘절(음력 설)");
    return s ? { name: s, kind: "season" } : null;
  }
  if (timezone === "Asia/Bangkok") {
    const name = TH_FIXED[md];
    return name ? { name: `공휴일 · ${name}`, kind: "holiday" } : null;
  }
  if (timezone === "Asia/Ho_Chi_Minh") {
    const name = VN_FIXED[md];
    if (name) return { name: `공휴일 · ${name}`, kind: "holiday" };
    const s = lunarNewYearSeason(date, "뗏(음력 설)");
    return s ? { name: s, kind: "season" } : null;
  }
  if (timezone !== "Asia/Tokyo") return null;
  const name = JP_HOLIDAYS[date];
  if (name) return { name: `공휴일 · ${name}`, kind: "holiday" };
  const season = jpSeason(md);
  if (season) return { name: season, kind: "season" };
  // 월요일 공휴일(연휴) 바로 다음 날 — 월요일 휴관인 미술관·박물관이 대신 쉬는 날 (춘분 연휴 뒤 3/23 화)
  const day = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  for (let d = day(date, -1); JP_HOLIDAYS[d]; d = day(d, -1)) {
    if (new Date(`${d}T00:00:00Z`).getUTCDay() === 1) return { name: "연휴 다음 날 — 미술관·박물관 휴관 많음", kind: "season" };
  }
  return null;
}

/** 여행 날짜들 중 공휴일·시즌 — 이어지는 같은 이름은 한 줄로 (출발 전 '알아 둘 날') */
export function holidaysIn(timezone: string, dates: string[]): (Holiday & { from: string; to: string })[] {
  const out: (Holiday & { from: string; to: string })[] = [];
  for (const date of dates) {
    const h = holidayOn(timezone, date);
    if (!h) continue;
    const last = out[out.length - 1];
    if (last && last.name === h.name && dates.indexOf(last.to) === dates.indexOf(date) - 1) last.to = date;
    else out.push({ ...h, from: date, to: date });
  }
  return out;
}
