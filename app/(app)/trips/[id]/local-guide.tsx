"use client";

// 현지 가이드 진입점 — Today 카드 / 여행 헤더 아이콘. 시트와 콘텐츠는 열 때 불러옴 (local-guide-sheet).
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { BookOpen, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { GUIDE_COUNTRY } from "@/lib/local-guide-meta";
import { dailyPhrase, dailyPhraseLang } from "@/lib/daily-phrase";
import { tripHour } from "@/lib/booking-time";
import { useNowMinute } from "@/lib/hooks/use-now-minute";

const loadSheet = () => import("./local-guide-sheet");
const LocalGuideSheet = dynamic(loadSheet, { ssr: false });

export function LocalGuideCard({
  timezone,
  city = null,
  className,
  variant = "card",
  months = [],
  dayIdx = -1,
  date,
  last = false,
  notes = null,
  trash = null,
}: {
  timezone: string;
  /** 기온을 볼 도시 (lib/climate) */
  city?: string | null;
  /** 여행 메모 — 쓰레기 수거 요일 */
  notes?: string | null;
  /** 쓰레기 분류를 볼 도시 (lib/garbage) */
  trash?: string | null;
  className?: string;
  /** 여행이 걸친 달 (1–12) — 생활 정보 맨 위 '여행 시기' 팁 */
  months?: number[];
  /** 여행 중 Day (0부터) — 카드에 '오늘의 한마디' */
  dayIdx?: number;
  /** 오늘 날짜(YYYY-MM-DD)와 마지막 날인지 — 새해·떠나는 날엔 그날 인사 */
  date?: string;
  last?: boolean;
  /** card: Today 탭 카드 / icon: 여행 헤더 아이콘 버튼 */
  variant?: "card" | "icon";
}) {
  const country = GUIDE_COUNTRY[timezone];
  const now = useNowMinute();
  const [open, setOpen] = useState(false);
  // 한 번 연 뒤로는 시트를 계속 마운트 (닫힘 애니메이션·스크롤 위치 유지)
  const [loaded, setLoaded] = useState(false);
  // 화면이 한가할 때 미리 받아 둠 — 서비스워커가 정적 파일로 캐시해서 현지에서 데이터가 끊겨도
  // 긴급 번호·회화가 열리게 (지연 로딩이 오프라인에서 깨지지 않도록)
  useEffect(() => {
    if (!country) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    const run = () => void loadSheet().catch(() => {});
    if (w.requestIdleCallback) w.requestIdleCallback(run);
    else setTimeout(run, 2000);
  }, [country]);
  if (!country) return null;
  const phrase = dailyPhrase(timezone, dayIdx, date, last, now ? tripHour(timezone, now) : undefined);
  const openSheet = () => {
    setLoaded(true);
    setOpen(true);
  };
  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={openSheet}
          aria-label={`${country} 회화·생활 정보`}
          className={className}
        >
          <BookOpen aria-hidden className="w-5 h-5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={openSheet}
          className={cn(
            "pressable w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] text-left",
            className,
          )}
        >
          <BookOpen aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
          <span className="flex-1 min-w-0">
            <span className="block text-body-s">{country} 회화 · 생활 정보</span>
            {phrase ? (
              // 여행 중엔 Day 마다 바뀌는 한마디 — 한 달이면 30개를 자연스럽게
              <span className="block text-micro text-[var(--color-text-3)]">
                <span className="text-[var(--color-cyan)] font-semibold">오늘의 한마디</span> {phrase.ko}
                <span className="block text-caption text-[var(--color-text)]" lang={dailyPhraseLang(timezone)}>
                  {phrase.local} <span className="text-micro text-[var(--color-text-3)]">{phrase.reading}</span>
                </span>
              </span>
            ) : (
              <span className="block text-micro text-[var(--color-text-3)] truncate">
                식당·쇼핑·택시 한마디, 환율 계산, 긴급 전화
              </span>
            )}
          </span>
          <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
        </button>
      )}
      {loaded && <LocalGuideSheet timezone={timezone} city={city} notes={notes} trash={trash} months={months} open={open} onOpenChange={setOpen} />}
    </>
  );
}
