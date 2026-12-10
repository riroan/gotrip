// 날씨 예보 — Open-Meteo (무료·키 없음). Day 헤더에 "☀️ 12°/4°".
// 외부로 나가는 정보 최소화: 여행 장소들의 중심 좌표를 소수 1자리(약 10km)로 반올림해 도시 수준만.
// 예보 범위(오늘~16일) 밖 날짜는 표시 안 함.

// sunset: 현지 "HH:MM" (Open-Meteo timezone=auto) — Today 에서 해 지기 전 일정 잡을 때
export type DayWeather = { emoji: string; label: string; max: number; min: number; sunset?: string };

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
    timezone: "auto",
    start_date: start,
    end_date: end,
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`forecast ${res.status}`);
  const json = (await res.json()) as { daily?: Daily };
  return json.daily ? parseDaily(json.daily) : {};
}
