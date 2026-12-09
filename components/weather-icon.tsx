// 날씨 아이콘 — lib/weather 의 라벨(맑음·비…)을 lucide 아이콘으로. 이모지는 글자(공유 텍스트)용으로만 남김.
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
  Thermometer,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BY_LABEL: Record<string, LucideIcon> = {
  맑음: Sun,
  "구름 조금": CloudSun,
  흐림: Cloud,
  안개: CloudFog,
  이슬비: CloudDrizzle,
  비: CloudRain,
  눈: CloudSnow,
  뇌우: CloudLightning,
};

export function WeatherIcon({ label, className }: { label: string; className?: string }) {
  const I = BY_LABEL[label] ?? Thermometer;
  return <I aria-hidden className={cn("inline-block w-[1.1em] h-[1.1em] align-[-0.2em]", className)} />;
}
