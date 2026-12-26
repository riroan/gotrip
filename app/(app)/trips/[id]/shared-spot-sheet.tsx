"use client";

// 구글 지도·블로그에서 '공유' 로 넘어온 장소 (/go/spot) — 이름·위치를 읽어 두고, 언제 갈지만 골라 담음.
import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { Button, DraggableSheet, Input } from "@/components/ui";
import { haversineKm } from "@/lib/geo";
import { haptic } from "@/lib/haptic";
import { useCreatePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { looksLikeMapsUrl } from "@/lib/maps-url";
import { guessPlaceKind } from "@/lib/place-guess";
import { soundsLike } from "@/lib/sound-match";
import { placeLabel } from "@/lib/place-label";
import { useToast } from "@/lib/toast";
import { formatDayMarker, type SharedSpot } from "@/lib/trip-helpers";
import { safeHttpUrl } from "@/lib/utils";
import { shutLabel, shutOn } from "@/lib/year-end";
import { useAssignMany } from "./use-assign-many";

type Props = { trip: TripDetail; todayIdx: number; spot: SharedSpot | null; onClose: () => void };
type Read = { name: string | null; address?: string; lat: number | null; lng: number | null; url: string };

export function SharedSpotSheet({ spot, onClose, ...rest }: Props) {
  return (
    <DraggableSheet open={!!spot} onOpenChange={(v) => !v && onClose()} title="이 장소 담기" description={rest.trip.title}>
      {spot && <Body key={`${spot.link}|${spot.name}`} spot={spot} onClose={onClose} {...rest} />}
    </DraggableSheet>
  );
}

/** 옆 가게와 헷갈리지 않게 — 자리가 같아도 이름까지 통해야 같은 곳 */
const alike = (a: string, names: (string | null)[]) => {
  const norm = (v: string) => v.toLowerCase().replace(/[\s()·・-]+/g, "");
  const x = norm(a);
  return x.length >= 2 && names.some((n) => !!n && norm(n).length >= 2 && (norm(n).includes(x) || x.includes(norm(n)) || soundsLike(a, n)));
};

function Body({ trip, todayIdx, spot, onClose }: Props & { spot: SharedSpot }) {
  const onMaps = !!spot.link && looksLikeMapsUrl(spot.link);
  const [read, setRead] = useState<Read | "loading" | "failed" | null>(onMaps ? "loading" : null);
  // 직접 고친 이름 — null 이면 공유·지도에서 읽은 이름
  const [typed, setTyped] = useState<string | null>(null);
  const [dayId, setDayId] = useState(0);
  // 신호가 느려 오래 걸리면 위치 없이라도 담을 수 있게
  const [slow, setSlow] = useState(false);
  // '이미 담은 그곳이야' 를 눌렀는지 — 자리와 이름이 비슷해도 건물 안 다른 가게일 수 있어 묻고 나서만
  const [same, setSame] = useState(false);
  const create = useCreatePlace(trip.id);
  const assign = useAssignMany(trip);
  const { show } = useToast();

  useEffect(() => {
    if (!onMaps) return;
    let gone = false;
    const t = setTimeout(() => setSlow(true), 4000);
    fetch("/api/places/from-url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: spot.link }) })
      .then((r) => (r.ok ? (r.json() as Promise<Read>) : null))
      .catch(() => null)
      .then((r) => !gone && setRead(r ?? "failed"));
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [onMaps, spot.link]);

  const place = read && typeof read === "object" ? read : null;
  const name = typed ?? (place?.name || spot.name);
  const link = safeHttpUrl(place?.url ?? spot.link);
  const kmTo = (p: { lat: number | null; lng: number | null }) => (place ? haversineKm(p, place) : null);
  // 같은 링크이거나 이름이 똑같을 때만 같은 곳 (이름이 같아도 멀면 다른 지점)
  const known = trip.places.find((p) => (!!link && p.link === link) || (!!name.trim() && [p.name, p.alias].includes(name.trim()) && (kmTo(p) ?? 0) < 0.3));
  const maybe = known ? undefined : trip.places.find((p) => (kmTo(p) ?? 9) < 0.1 && alike(name, [p.name, p.alias]));
  const saved = known ?? (same ? maybe : undefined);
  const waiting = read === "loading" && !saved;
  const savedDays = saved ? trip.days.flatMap((d, i) => (d.items.some((it) => it.placeId === saved.id) ? [`Day ${i + 1}`] : [])) : [];
  const day = trip.days.find((d) => d.id === dayId);
  const there = !!saved && (day ? day.items.some((it) => it.placeId === saved.id) : true);
  const target = saved ?? { name, lat: place?.lat ?? null, lng: place?.lng ?? null, notes: null };
  const shut = day && shutOn(target, day.date.slice(0, 10)) ? shutLabel(target, day.date.slice(0, 10)) : null;

  function add() {
    if (!name.trim() || there || (waiting && !slow)) return;
    haptic();
    if (saved && day) assign([{ placeId: saved.id, dayId: day.id, startTime: null }], true);
    else
      create.mutate({
        dayId: day?.id ?? null,
        name: name.trim(),
        address: place?.address ?? null,
        lat: place?.lat ?? null,
        lng: place?.lng ?? null,
        category: guessPlaceKind(name),
        link: link && link.length <= 500 ? link : null,
        notes: null,
        googlePlaceId: null,
      });
    show({ variant: "success", title: day ? `${formatDayMarker(day.date)}에 넣었어` : "날짜 미정으로 모아둠", description: saved ? placeLabel(saved) : name.trim() });
    onClose();
  }

  return (
    <form
      className="mt-3 pb-4 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <Input
        value={name}
        onChange={(e) => setTyped(e.target.value)}
        maxLength={100}
        aria-label="장소 이름"
        placeholder={read === "loading" ? "지도에서 읽는 중…" : "장소 이름"}
      />
      <p role="status" className="-mt-1 flex items-start gap-1.5 text-caption text-[var(--color-text-3)]">
        <MapPin aria-hidden className="mt-0.5 w-3.5 h-3.5 shrink-0" />
        <span className="min-w-0 break-words">
          {saved
            ? `이미 담아 둔 곳 — ${placeLabel(saved)} · ${savedDays.length > 0 ? savedDays.slice(0, 4).join(", ") : "날짜 미정"}`
            : read === "loading"
              ? "지도에서 이름과 위치를 읽는 중…"
              : place?.lat != null
                ? (place.address ?? "위치까지 같이 담겨")
                : read === "failed"
                  ? "지도에서 위치를 못 읽었어 — 이름과 링크만 담겨"
                  : "위치 없이 이름과 링크만 담겨"}
        </span>
      </p>
      {maybe && !same && (
        <button type="button" onClick={() => setSame(true)} className="pressable -mt-2 self-start min-h-11 text-left text-caption font-semibold text-[var(--color-cyan)]">
          혹시 담아 둔 &lsquo;{placeLabel(maybe)}&rsquo; 그곳이면 눌러 줘
        </button>
      )}
      <label className="flex items-center gap-3 text-body-s">
        <span className="shrink-0">언제 갈까</span>
        <select
          value={dayId}
          onChange={(e) => setDayId(Number(e.target.value))}
          className="flex-1 min-w-0 h-11 pl-3 pr-8 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-body-s"
        >
          <option value={0}>날짜 미정 — 나중에</option>
          {trip.days.slice(Math.max(0, todayIdx)).map((d) => (
            <option key={d.id} value={d.id}>
              {trip.days.indexOf(d) === todayIdx ? "오늘 · " : ""}
              {formatDayMarker(d.date)}
              {d.title ? ` ${d.title}` : ""} · {d.items.length}곳
            </option>
          ))}
        </select>
      </label>
      {shut && <p className="-mt-1 text-caption font-semibold text-[var(--color-danger)]">{shut}</p>}
      <Button type="submit" full disabled={!name.trim() || there || (waiting && !slow)}>
        {there ? (day ? "그날에 이미 있어" : "이미 담아 뒀어") : waiting ? (slow ? "위치 없이 담기" : "위치 읽는 중…") : "담기"}
      </Button>
    </form>
  );
}
