// 날씨 예보 — Open-Meteo (무료·키 없음). Day 헤더에 "☀️ 12°/4°".
// 외부로 나가는 정보 최소화: 여행 장소들의 중심 좌표를 소수 1자리(약 10km)로 반올림해 도시 수준만.
// 예보 범위(오늘~16일) 밖 날짜는 표시 안 함.

// sunset: 현지 "HH:MM" (Open-Meteo timezone=auto) — Today 에서 해 지기 전 일정 잡을 때
// rain: 비 올 확률 60% 이상인 시간대 (7–22시 중 첫·마지막 시) — Today 에서 "비 15–19시"
export type DayWeather = { emoji: string; label: string; max: number; min: number; sunset?: string; rain?: { from: number; to: number } };

// WMO weather code → 이모지·이름
export function weatherInfo(code: number): { emoji: string; label: string } {
  if (code === 0) return { emoji: "☀️", label: "맑음" };
  if (code <= 2) return { emoji: "🌤️", label: "구름 조금" };
  if (code === 3) return { emoji: "☁️", label: "흐림" };
  if (code === 45 || code === 48) return { emoji: "🌫️", label: "안개" };
  if (code >= 51 && code <= 57) return { emoji: "🌦️", label: "이슬비" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { emoji: "🌧️", label: "비" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { emoji: "🌨️", label: "눈" };
  if (code >= 95) return { emoji: "⛈️", label: "뇌우" };
  return { emoji: "🌡️", label: "날씨" };
}

export function roundCoord(n: number): number {
  return Math.round(n * 10) / 10;
}

type Daily = {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  sunset?: string[];
};

export function parseDaily(daily: Daily): Record<string, DayWeather> {
  const out: Record<string, DayWeather> = {};
  daily.time.forEach((date, i) => {
    const code = daily.weather_code[i];
    const max = daily.temperature_2m_max[i];
    const min = daily.temperature_2m_min[i];
    if (code == null || max == null || min == null) return;
    out[date] = { ...weatherInfo(code), max: Math.round(max), min: Math.round(min) };
    const sunset = daily.sunset?.[i]?.slice(11, 16);
    if (sunset) out[date].sunset = sunset;
  });
  return out;
}

type Hourly = { time: string[]; precipitation_probability: (number | null)[] };

/** 날짜별 비 시간대 — 낮(7–22시) 중 강수 확률 60% 이상인 첫 시·마지막 시 */
export function rainWindows(h: Hourly): Record<string, { from: number; to: number }> {
  const out: Record<string, { from: number; to: number }> = {};
  h.time.forEach((t, i) => {
    const hour = Number(t.slice(11, 13));
    if (hour < 7 || hour > 22 || (h.precipitation_probability[i] ?? 0) < 60) return;
    const date = t.slice(0, 10);
    const w = out[date];
    out[date] = w ? { from: w.from, to: hour } : { from: hour, to: hour };
  });
  return out;
}

export async function fetchForecast(
  lat: number,
  lng: number,
  start: string,
  end: string,
): Promise<Record<string, DayWeather>> {
  const params = new URLSearchParams({
    latitude: String(roundCoord(lat)),
    longitude: String(roundCoord(lng)),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunset",
    hourly: "precipitation_probability",
    timezone: "auto",
    start_date: start,
    end_date: end,
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`forecast ${res.status}`);
  const json = (await res.json()) as { daily?: Daily; hourly?: Hourly };
  const days = json.daily ? parseDaily(json.daily) : {};
  if (json.hourly) for (const [d, w] of Object.entries(rainWindows(json.hourly))) if (days[d]) days[d].rain = w;
  return days;
}

// 비 오면 미룰 만한 야외 — 이름(별명 포함)으로 추정: 공원·정원·강변 등 (꽃구경 명소 대부분)
// 벚꽃 명소 카드(lib/sakura)로 담는 곳도 — 교엔(御苑)·○○의 길·아라시야마·치도리가후치
const OUTDOOR = /공원|정원|강변|강(?:\s|$)|산책로|의 길|가든|교엔|벚꽃|아라시야마|치도리가후치|公園|庭園|御苑|川(?:沿い|\s|$)|緑道|の道|桜(?!井|木町|田|坂|新町)|嵐山|千鳥ヶ淵|\bpark\b|garden/i;
// 이름에 공원·강이 들어가도 건물 안인 곳 ("○○파크 호텔", "공원 앞 카페")
const UNDER_ROOF = /호텔|카페|식당|레스토랑|ホテル|旅館|カフェ|食堂|hotel|\binn\b|cafe|restaurant/i;
export function isOutdoor(p: { name: string; alias?: string | null }): boolean {
  const text = `${p.name} ${p.alias ?? ""}`;
  return OUTDOOR.test(text) && !UNDER_ROOF.test(text);
}

// 비 오는 날 갈 만한 실내 — 미술관·박물관·수족관·백화점 등
const INDOOR = /미술관|박물관|기념관|뮤지엄|수족관|백화점|쇼핑몰|museum|aquarium|美術館|博物館|水族館|百貨店|デパート|ミュージアム/i;
export function isIndoor(p: { name: string; alias?: string | null }): boolean {
  return INDOOR.test(`${p.name} ${p.alias ?? ""}`);
}

/** 비·눈 오는 날 (우산·야외 미루기) / 맑은 날 (꽃구경·야외 추천) */
export const isWet = (w: DayWeather | undefined): w is DayWeather => !!w && /비|눈|뇌우|이슬비/.test(w.label);
export const isSunny = (w: DayWeather | undefined): w is DayWeather => !!w && /맑음|구름 조금/.test(w.label);

/** 오늘과 내일의 기온 차 (최고·최저 평균). 옷을 바꿔 입을 만큼(4° 이상)일 때만 */
export function tempChange(today: DayWeather | undefined, tomorrow: DayWeather | undefined): number | null {
  if (!today || !tomorrow) return null;
  const d = Math.round((tomorrow.max + tomorrow.min - today.max - today.min) / 2);
  return Math.abs(d) >= 4 ? d : null;
}

/** 빨래 말리기 좋은 날 — 뒤로 사흘 안의 맑은 날, 없으면 비 안 오는 날 */
export function dryDay(weather: Record<string, DayWeather>, nextDates: string[]): string | null {
  const near = nextDates.slice(0, 3).filter((d) => weather[d]);
  return near.find((d) => isSunny(weather[d])) ?? near.find((d) => !isWet(weather[d])) ?? null;
}
