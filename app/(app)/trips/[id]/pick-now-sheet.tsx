"use client";

// "지금 어디 가지?" — 저장해 둔 곳과 다녀와서 좋았던 곳을 지금 열려 있고 가까운 순으로.
// 못 고르겠으면 하나 골라 줌.
import { useMemo, useState } from "react";
import { Clock, Dices, Star } from "lucide-react";
import { DraggableSheet } from "@/components/ui";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { stayHomeOn } from "@/lib/day-hops";
import { formatCountdown, wallClockNow } from "@/lib/booking-time";
import { formatKm, walkMinutes } from "@/lib/geo";
import { haptic } from "@/lib/haptic";
import { nextFixed, pickNow, pickOne, type Candidate, type PickKind } from "@/lib/pick-now";
import { placeLabel } from "@/lib/place-label";
import { cn } from "@/lib/utils";
import { cashOnly } from "@/lib/weekday-notes";
import { canNavigate, googleDirectionsUrl } from "./directions-menu";
import { useAddToDay, useMoveItem } from "./today-cards";

const KINDS: { value: PickKind; label: string }[] = [
  { value: "food", label: "먹을 곳" },
  { value: "cafe", label: "카페" },
  { value: "see", label: "볼거리" },
];

type Props = { trip: TripDetail; todayIdx: number; now: Date; userLocation: { lat: number; lng: number } | null };

/** 저장한 곳이 있을 때만 — Today 일정 아래 */
export function PickNow(props: Props) {
  const [open, setOpen] = useState(false);
  if (!props.trip.places.some((p) => p.category !== "stay")) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pressable mt-4 w-full h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-line-2)] bg-[var(--color-surface)] text-body-s font-semibold"
      >
        <Dices aria-hidden className="w-4 h-4 text-[var(--color-cyan)]" />
        지금 어디 갈까
      </button>
      <DraggableSheet
        open={open}
        onOpenChange={setOpen}
        title="지금 어디 갈까"
        description={props.userLocation ? "저장한 곳 중 지금 열려 있고 가까운 순" : "내 위치를 몰라서 숙소에서 가까운 순"}
      >
        <Body {...props} onDone={() => setOpen(false)} />
      </DraggableSheet>
    </>
  );
}

function Body({ trip, todayIdx, now, userLocation, onDone }: Props & { onDone: () => void }) {
  const wall = wallClockNow(trip.timezone, now)?.slice(11, 16) ?? "12:00";
  const [kind, setKind] = useState<PickKind>("food");
  const [fresh, setFresh] = useState(false); // 안 가 본 곳만
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const addToDay = useAddToDay(trip);
  const moveItem = useMoveItem(trip);
  const list = useMemo(() => {
    // 떠나는 날은 오늘 밤 숙소가 없음 — 어젯밤 숙소에서
    const on = (i: number) => (trip.days[i] ? stayHomeOn(trip, trip.days[i].date.slice(0, 10)) : undefined);
    const home = on(todayIdx) ?? on(todayIdx - 1);
    const origin = userLocation ?? (home?.lat != null && home.lng != null ? { lat: home.lat, lng: home.lng } : null);
    return pickNow(trip, { kind, todayIdx, wall, origin });
  }, [trip, todayIdx, wall, userLocation, kind]);
  const visible = fresh ? list.filter((x) => x.times === 0) : list;
  const hit = visible.find((x) => x.place.id === picked);
  const rest = visible.filter((x) => x !== hit);
  const shown = all ? rest : rest.slice(0, 8);

  const row = (x: Candidate, big = false) => {
    const { place: p, km } = x;
    const label = placeLabel(p);
    const walk = km == null ? null : walkMinutes(km);
    const facts = [
      km != null && formatKm(km),
      walk != null && `도보 ${walk}분`,
      x.times > 0 && `${todayIdx === x.last ? "오늘" : `${todayIdx - x.last!}일 전`} 다녀옴${x.times > 1 ? ` · ${x.times}번` : ""}`,
      x.later && `Day ${x.later.dayIdx + 1} 일정`,
      cashOnly(p.notes) && "현금만",
    ].filter(Boolean);
    return (
      <div className={cn("flex items-center gap-1 py-2", x.state === "closed" && "opacity-60")}>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={cn("truncate font-semibold", big ? "text-title" : "text-body-s")}>{label}</span>
            {x.rating != null && (
              <span aria-label={`별점 ${x.rating}`} className="shrink-0 inline-flex items-center gap-0.5 text-micro text-[var(--color-amber)] tabular-nums">
                <Star aria-hidden className="w-3 h-3 fill-current" />
                {x.rating}
              </span>
            )}
          </div>
          <div className="text-micro text-[var(--color-text-3)] tabular-nums">
            {x.label && (
              <span className={cn("font-semibold", x.state === "open" && x.label === "영업 중" ? "text-[var(--color-cyan)]" : "text-[var(--color-amber)]")}>
                {x.label}
                {facts.length > 0 && " · "}
              </span>
            )}
            {facts.join(" · ")}
          </div>
        </div>
        {canNavigate(p) && (
          <a
            href={googleDirectionsUrl(p, walk != null ? "walking" : "transit")}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label} 길찾기`}
            className="pressable shrink-0 min-h-11 px-2 inline-flex items-center text-caption font-semibold text-[var(--color-cyan)]"
          >
            길찾기
          </a>
        )}
        <button
          type="button"
          aria-label={`${label} 오늘 일정에 넣기`}
          onClick={() => {
            onDone();
            if (x.later) moveItem(x.later.itemId, x.later.dayIdx, todayIdx, `${label} — Day ${x.later.dayIdx + 1} 에서 오늘로 옮겼어`);
            else addToDay(p.id, todayIdx, `${label} — 오늘 일정에 넣었어`);
          }}
          className="pressable shrink-0 min-h-11 px-2 text-caption font-semibold text-[var(--color-text-2)]"
        >
          {x.later ? "오늘로" : "+ 오늘"}
        </button>
      </div>
    );
  };

  const fixed = nextFixed(trip.bookings, trip.days[todayIdx].date.slice(0, 10), wall);

  return (
    <div className="mt-3">
      {fixed && (
        <p role="status" className="mb-3 flex items-start gap-2 text-caption font-semibold text-[var(--color-amber)]">
          <Clock aria-hidden className="w-4 h-4 mt-0.5 shrink-0" />
          <span className="min-w-0 tabular-nums">
            {fixed.time} {fixed.what} {formatCountdown(fixed.left)} 남음 <span className="font-normal text-[var(--color-text-2)]">— {fixed.title}</span>
          </span>
        </p>
      )}
      <div role="group" aria-label="종류" className="grid grid-cols-3 gap-1 p-1 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            aria-pressed={kind === k.value}
            onClick={() => {
              setKind(k.value);
              setPicked(null);
              setAll(false);
            }}
            className={cn("pressable h-10 rounded-[var(--radius-sm)] text-caption font-semibold", kind === k.value ? "bg-[var(--color-elevated)] text-[var(--color-text)]" : "text-[var(--color-text-3)]")}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          disabled={!visible.some((x) => x.state !== "closed")}
          onClick={() => {
            haptic();
            setPicked(pickOne(visible, picked)?.place.id ?? null);
          }}
          className="pressable flex-1 h-11 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] text-caption font-semibold disabled:opacity-40"
        >
          <Dices aria-hidden className="w-4 h-4" />
          {hit ? "다른 데로" : "하나 골라 줘"}
        </button>
        <button
          type="button"
          aria-pressed={fresh}
          onClick={() => {
            setFresh(!fresh);
            setPicked(null);
          }}
          className={cn(
            "pressable h-11 px-3 rounded-[var(--radius-md)] border text-caption font-semibold",
            fresh ? "border-[var(--color-cyan)] text-[var(--color-cyan)]" : "border-[var(--color-line-2)] text-[var(--color-text-2)]",
          )}
        >
          안 가 본 곳만
        </button>
      </div>
      {hit && (
        <div aria-live="polite" className="mt-3 px-3 rounded-[var(--radius-md)] border border-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_8%,var(--color-surface))]">
          {row(hit, true)}
        </div>
      )}
      {visible.length === 0 ? (
        <p className="py-8 text-center text-body-s text-[var(--color-text-3)]">
          {fresh && list.length > 0 ? "안 가 본 곳은 다 가 봤어" : "근처에 저장해 둔 곳이 없어. 가고 싶은 곳을 Plan 에 모아 두면 여기서 골라 줄게"}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--color-line)]">
          {shown.map((x) => (
            <li key={x.place.id}>{row(x)}</li>
          ))}
        </ul>
      )}
      {shown.length < rest.length && (
        <button type="button" onClick={() => setAll(true)} className="pressable w-full h-11 text-caption text-[var(--color-cyan)]">
          {rest.length - shown.length}곳 더 보기
        </button>
      )}
    </div>
  );
}
