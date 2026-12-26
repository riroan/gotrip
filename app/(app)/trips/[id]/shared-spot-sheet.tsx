"use client";

// 구글 지도·블로그에서 '공유' 로 넘어온 장소 (/go/spot) — 이름·위치를 읽어 두고, 언제 갈지만 골라 담음.
import { useEffect, useState } from "react";
import { MapPin, Search } from "lucide-react";
import { Button, DraggableSheet, Input } from "@/components/ui";
import { haversineKm } from "@/lib/geo";
import { haptic } from "@/lib/haptic";
import { inferCategory, usePlacesAutocomplete, type KeywordResult } from "@/lib/hooks/use-places-autocomplete";
import { searchBias } from "@/lib/search-bias";
import { useCreatePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { looksLikeMapsUrl } from "@/lib/maps-url";
import { guessPlaceKind } from "@/lib/place-guess";
import { findSame } from "@/lib/same-place";
import { soundsLike } from "@/lib/sound-match";
import { placeLabel } from "@/lib/place-label";
import { useToast } from "@/lib/toast";
import { formatDayMarker, type SharedSpot } from "@/lib/trip-helpers";
import { safeHttpUrl } from "@/lib/utils";
import { shutLabel, shutOn } from "@/lib/year-end";
import { useAssignMany } from "./use-assign-many";

type Props = { trip: TripDetail; todayIdx: number; spot: SharedSpot | null; onClose: () => void };
type Read = { name: string | null; address?: string; lat: number | null; lng: number | null; url: string; googlePlaceId?: string; types?: string[] | null };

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
  // 블로그·타베로그·인스타처럼 위치가 없는 링크 — 이름으로 구글에서 찾아 고름 (누를 때만, 과금)
  const { ready, findByKeyword } = usePlacesAutocomplete();
  const [hits, setHits] = useState<KeywordResult[] | "finding" | null>(null);
  // 고른 뒤엔 목록을 접어 두고, 잘못 골랐으면 다시 폄
  const [folded, setFolded] = useState(false);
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
  const known = findSame(trip.places, { name: read === "loading" && !slow ? "" : name, link: onMaps ? link : null, googlePlaceId: place?.googlePlaceId, lat: place?.lat, lng: place?.lng });
  const maybe = known ? undefined : trip.places.find((p) => (kmTo(p) ?? 9) < 0.1 && alike(name, [p.name, p.alias]));
  const saved = known ?? (same ? maybe : undefined);
  const waiting = read === "loading" && !saved;
  const savedDays = saved ? trip.days.flatMap((d, i) => (d.items.some((it) => it.placeId === saved.id) ? [`Day ${i + 1}`] : [])) : [];
  const day = trip.days.find((d) => d.id === dayId);
  const there = !!saved && (day ? day.items.some((it) => it.placeId === saved.id) : true);
  const target = saved ?? { name, lat: place?.lat ?? null, lng: place?.lng ?? null, notes: null };
  const shut = day && shutOn(target, day.date.slice(0, 10)) ? shutLabel(target, day.date.slice(0, 10)) : null;

  const picked = !!place?.googlePlaceId;
  // 이름만 같은 다른 지점일 수도 있어, 저장한 곳과 같아 보여도 찾을 수 있게
  const placeless = !waiting && (picked || (place?.lat == null && !(saved && onMaps)));

  async function find() {
    if (!name.trim() || hits === "finding") return;
    setHits("finding");
    setFolded(false);
    const found = await findByKeyword(name, { bounds: searchBias(trip.places, trip.timezone, trip.title) });
    setHits(found?.slice(0, 4) ?? null);
    if (!found) show({ variant: "error", title: "찾지 못했어", description: "인터넷 연결을 확인하고 다시 눌러 줘" });
  }
  function pick(r: KeywordResult) {
    setRead({ name: r.name, address: r.address ?? undefined, lat: r.lat, lng: r.lng, url: spot.link ?? "", googlePlaceId: r.placeId, types: r.types });
    setTyped(null);
    setSame(false);
    setFolded(true);
  }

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
        category: place?.googlePlaceId ? inferCategory(place.types, name) : guessPlaceKind(name),
        link: link && link.length <= 500 ? link : null,
        notes: null,
        googlePlaceId: place?.googlePlaceId ?? null,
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
                  : `위치 없이 ${link ? "이름과 링크만" : "이름만"} 담겨`}
        </span>
      </p>
      {placeless && ready && (
        <div className="-mt-1 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={picked && folded ? () => setFolded(false) : find}
            disabled={!name.trim() || hits === "finding"}
            className="pressable self-start h-11 px-3 inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-caption font-semibold disabled:opacity-60"
          >
            <Search aria-hidden className="w-4 h-4" />
            {hits === "finding" ? "찾는 중…" : picked && folded ? "다른 곳으로 바꾸기" : saved ? "다른 지점이면 위치 찾기" : "이 이름으로 위치 찾기"}
          </button>
          {!folded && Array.isArray(hits) &&
            (hits.length === 0 ? (
              <p className="text-caption text-[var(--color-text-3)]">여행지 근처엔 없어 — 가게 이름만 남기고 다시 찾아 봐</p>
            ) : (
              <ul aria-label="찾은 곳" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)] overflow-hidden">
                {hits.map((r) => (
                  <li key={r.placeId}>
                    <button type="button" onClick={() => pick(r)} className="pressable w-full min-h-[52px] px-3 py-2 text-left">
                      <span className="block text-body-s font-medium truncate">{r.name}</span>
                      {r.address && <span className="block text-micro text-[var(--color-text-3)] truncate">{r.address}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}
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
