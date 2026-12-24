"use client";

// 쓰레기 분류 찾기 — 물건 이름을 치면 어디에, 어떻게, 메모에 요일이 있으면 다음에 언제.
import { useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { DraggableSheet } from "@/components/ui";
import { findGarbage, garbageIn, isOsaka, nextPickup, type GarbageItem, type GarbageKind } from "@/lib/garbage";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { wallClockNow } from "@/lib/booking-time";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { parseGarbage } from "@/lib/weekday-notes";

const COLOR: Record<GarbageKind, string> = {
  burn: "var(--color-danger)",
  nonburn: "var(--color-living)",
  can: "var(--color-cyan)",
  plastic: "var(--color-violet)",
  paper: "var(--color-amber)",
  cloth: "var(--color-ok)",
  large: "var(--color-text-3)",
  box: "var(--color-text-3)",
};

type Props = { notes: string | null; timezone: string; /** 묵는 도시 — 오사카는 분류가 달라 */ city?: string | null };

export function GarbageSheet({ open, onOpenChange, ...props }: Props & { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <DraggableSheet open={open} onOpenChange={onOpenChange} title="쓰레기 분류 찾기" srDescription="물건 이름으로 어디에 버리는지 찾기">
      <GarbageLookup {...props} stick />
    </DraggableSheet>
  );
}

/** stick: 찾기 칸을 위에 붙임 — 가이드 안에선 탭 줄이 이미 붙어 있어서 끔 */
export function GarbageLookup({ notes, timezone, city, stick = false }: Props & { stick?: boolean }) {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const rules = parseGarbage(notes);
  const list = findGarbage(q);
  return (
    // 결과 수에 따라 시트가 오르내리며 입력칸이 움직이지 않게
    <div className="min-h-[72dvh]">
      <div className={cn("py-2", stick && "sticky top-0 z-10 -mx-5 px-5 bg-[var(--color-overlay)]")}>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-3)]" />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="우산, 보조배터리, 우유팩…"
            aria-label="버릴 물건"
            className="w-full h-12 pl-9 pr-11 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-body outline-none focus:border-[var(--color-cyan)]"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                inputRef.current?.focus();
              }}
              aria-label="지우기"
              className="pressable absolute right-0.5 top-0.5 w-11 h-11 inline-flex items-center justify-center text-[var(--color-text-3)]"
            >
              <X aria-hidden className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      <p className="text-micro text-[var(--color-text-3)]">
        {isOsaka(city) ? "오사카시 기준이야 — 안 타는 쓰레기가 따로 없어. 건물 안내문이 먼저" : "흔한 분류야. 동네·건물마다 달라서 안내문이 먼저"}
        {rules.length === 0 && ` · 여행 메모에 '쓰레기 — ${isOsaka(city) ? "보통" : "타는"} 쓰레기: 월·목' 처럼 적으면 다음 날짜도 보여 줄게`}
      </p>
      {list.length === 0 ? (
        <p className="py-8 text-center text-body-s text-[var(--color-text-3)]">
          목록에 없어. 30cm 가 넘으면 대형, 아니면 건물 안내문이나 집주인에게 물어봐
        </p>
      ) : (
        <GarbageRows list={list} notes={notes} timezone={timezone} city={city} />
      )}
    </div>
  );
}

/** 분류·버리는 법·(메모에 요일이 있으면) 다음 내놓는 날 */
export function GarbageRows({ list, notes, timezone, city }: Props & { list: GarbageItem[] }) {
  const now = useNowMinute();
  const wall = now ? wallClockNow(timezone, now) : null;
  const rules = parseGarbage(notes);
  // 아침 8시가 지나면 오늘 것은 이미 걷어 감 → 내일부터
  const today = wall?.slice(0, 10);
  const from = today && Number(wall!.slice(11, 13)) >= 8 ? new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : today;
  const when = (kind: GarbageKind) => {
    const d = from && nextPickup(rules, kind, from, city);
    if (!d) return null;
    return d === today ? "오늘 아침" : formatDayMarker(`${d}T00:00:00Z`);
  };
  return (
    <ul className="divide-y divide-[var(--color-line)]">
      {list.map((it) => {
        const k = garbageIn(it, city);
        const next = when(k.kind);
        return (
          <li key={it.name} className="py-2.5">
            <div className="flex items-baseline gap-2">
              <span className="flex-1 min-w-0 text-body-s font-semibold">{it.name}</span>
              <span className="shrink-0 inline-flex items-center gap-1.5 text-caption font-semibold">
                <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: COLOR[k.kind] }} />
                {k.ko}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2 text-micro text-[var(--color-text-3)]">
              <span className="flex-1 min-w-0">{k.how ?? <span lang="ja">{k.ja}</span>}</span>
              {next && <span className={cn("shrink-0 tabular-nums", next === "오늘 아침" ? "font-semibold text-[var(--color-amber)]" : "text-[var(--color-text-2)]")}>{next}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
