"use client";

// 지금 여기 기억하기 — 자전거 세운 곳·짐 맡긴 로커(찾으면 지움)와 지나가다 본 가게(장소로 저장).
// 지도 검색 없이 GPS 로만 남겨서 인터넷이 없어도 됨.
import { guessPlaceKind } from "@/lib/place-guess";
import { useEffect, useRef, useState } from "react";
import { Bike, Luggage, MapPinPlus } from "lucide-react";
import { Button, chipClass, DraggableSheet, Input, Label } from "@/components/ui";
import { formatKm, haversineKm, walkMinutes } from "@/lib/geo";
import { getHere, type Here } from "@/lib/here";
import { haptic } from "@/lib/haptic";
import { useCreatePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { readLocalStorageString, SSR_SENTINEL, useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { agoLabel, nightsSince, parseSpots, putSpot, type Spot, type SpotKind } from "@/lib/spots";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { googleDirectionsUrl } from "./directions-menu";
import { primeKeyboard } from "@/lib/prime-keyboard";

const KIND: Record<SpotKind, { Icon: typeof Bike; title: string; button: string; found: string; memo: string }> = {
  bike: { Icon: Bike, title: "자전거 세운 곳", button: "자전거", found: "찾았어", memo: "메모 (예: 지하 2층 A열)" },
  locker: { Icon: Luggage, title: "짐 맡긴 로커", button: "짐 맡김", found: "꺼냈어", memo: "메모 (예: 남쪽 출구 1234번)" },
};
const CATS = [
  { value: "food", label: "맛집" },
  { value: "cafe", label: "카페" },
  { value: "sight", label: "명소" },
  { value: "etc", label: "기타" },
] as const;

const NO_HERE = { variant: "error", title: "위치를 못 잡았어", description: "위치 권한을 켜거나, 하늘이 보이는 곳에서 다시 눌러 줘" } as const;

function useSpots(tripId: number) {
  const key = `gotrip:spots:${tripId}`;
  const [raw, setRaw] = useLocalStorageString(key);
  // 위치를 잡는 몇 초·되돌리기 토스트 사이에 다른 카드가 바뀔 수 있어 늘 지금 저장된 값에서 고침
  const update = (f: (cur: Spot[]) => Spot[]) => setRaw(JSON.stringify(f(parseSpots(readLocalStorageString(key)))));
  return { ready: raw !== SSR_SENTINEL, spots: parseSpots(raw), update };
}

/** 기억해 둔 곳 — 있을 때만, Today 위쪽에 */
export function SpotCards({ trip, now, userLocation }: { trip: TripDetail; now: Date; userLocation: { lat: number; lng: number } | null }) {
  const { spots, update } = useSpots(trip.id);
  const { show } = useToast();
  if (spots.length === 0) return null;
  return (
    <section aria-label="기억해 둔 곳" className="mb-4 flex flex-col gap-2">
      {spots.map((s) => {
        const k = KIND[s.kind];
        const km = userLocation ? haversineKm(userLocation, s) : null;
        const walk = km == null ? null : walkMinutes(km);
        const nights = s.kind === "locker" ? nightsSince(s.at, now, trip.timezone) : 0;
        return (
          <div key={s.kind} className="px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line-2)] bg-[var(--color-surface)]">
            <div className="flex items-center gap-2.5">
              <k.Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
              <div className="flex-1 min-w-0">
                <div className="text-body-s font-semibold truncate">{k.title}</div>
                <div className="text-micro text-[var(--color-text-3)] tabular-nums">
                  {[agoLabel(s.at, now), km != null && formatKm(km), walk != null && `도보 ${walk}분`].filter(Boolean).join(" · ")}
                </div>
              </div>
              <a
                href={googleDirectionsUrl({ name: k.title, alias: null, address: null, lat: s.lat, lng: s.lng, googlePlaceId: null }, "walking")}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${k.title} 길찾기`}
                className="pressable tap-target shrink-0 px-2 text-caption font-semibold text-[var(--color-cyan)]"
              >
                길찾기
              </a>
              <button
                type="button"
                onClick={() => {
                  update((l) => l.filter((x) => x.kind !== s.kind));
                  haptic();
                  show({ variant: "success", title: `${k.title} — 지웠어`, action: { label: "되돌리기", onClick: () => update((l) => putSpot(l, s)) } });
                }}
                className="pressable tap-target shrink-0 px-2 text-caption font-semibold text-[var(--color-text-2)]"
              >
                {k.found}
              </button>
            </div>
            {/* 층·번호는 GPS 로 모름 */}
            <input
              value={s.memo}
              onChange={(e) => update((l) => l.map((x) => (x.kind === s.kind ? { ...x, memo: e.target.value.slice(0, 80) } : x)))}
              placeholder={k.memo}
              aria-label={`${k.title} 메모`}
              enterKeyHint="done"
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
              className="mt-1.5 w-full h-9 px-2.5 rounded-[var(--radius-sm)] bg-[var(--color-app)] border border-[var(--color-line)] text-[16px] outline-none focus:border-[var(--color-cyan)] placeholder:text-caption placeholder:text-[var(--color-text-4)]"
            />
            {nights > 0 && trip.timezone === "Asia/Tokyo" && (
              <p className={cn("mt-1.5 text-micro", nights >= 2 ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]")}>
                날이 {nights}번 바뀌었어 — 보통 하루치씩 더 내고 꺼내. 사흘이 넘으면 따로 보관하는 곳이 많아
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** 저장 버튼 셋 */
export function RememberHere({ trip }: { trip: TripDetail }) {
  const { ready, spots, update } = useSpots(trip.id);
  const { show } = useToast();
  const [busy, setBusy] = useState<SpotKind | null>(null);
  const [shop, setShop] = useState(false);

  async function remember(kind: SpotKind) {
    if (busy) return;
    setBusy(kind);
    const here = await getHere({ precise: true });
    setBusy(null);
    if (!here) return show(NO_HERE);
    const before = spots.find((s) => s.kind === kind);
    update((l) => putSpot(l, { kind, ...here, at: new Date().toISOString(), memo: "" }));
    haptic();
    show({
      variant: "success",
      title: `${KIND[kind].title} 기억했어`,
      description: here.accuracy > 50 ? `위치 오차가 ${Math.round(here.accuracy)}m 정도야 — 메모도 적어 둬` : "Today 위쪽에서 길찾기",
      // 하나씩만 기억해서 전에 적어 둔 자리는 바뀜
      action: before && { label: "전 자리로", onClick: () => update((l) => putSpot(l, before)) },
    });
  }

  const pill =
    "pressable flex-1 min-w-0 h-11 px-1 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line)] text-caption font-semibold disabled:opacity-60";
  return (
    <section aria-label="지금 여기 기억하기" className="mb-4">
      <h3 className="mb-1.5 text-caption font-semibold text-[var(--color-text-3)]">지금 여기 기억하기</h3>
      <div className="flex gap-1.5">
        {(["bike", "locker"] as const).map((kind) => {
          const { Icon, button } = KIND[kind];
          return (
            <button key={kind} type="button" disabled={!ready || busy != null} onClick={() => remember(kind)} className={pill}>
              <Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
              <span className="truncate">{busy === kind ? "찾는 중…" : button}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            primeKeyboard();
            setShop(true);
          }}
          className={pill}
        >
          <MapPinPlus aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
          <span className="truncate">가게 저장</span>
        </button>
      </div>
      <ShopSheet tripId={trip.id} open={shop} onOpenChange={setShop} />
    </section>
  );
}

function ShopSheet({ tripId, open, onOpenChange }: { tripId: number; open: boolean; onOpenChange: (v: boolean) => void }) {
  const create = useCreatePlace(tripId);
  const { show } = useToast();
  const [name, setName] = useState("");
  const [memo, setMemo] = useState("");
  const [picked, setCat] = useState<(typeof CATS)[number]["value"] | null>(null);
  // 직접 고르기 전엔 이름을 보고 ('…커피' 면 카페)
  const cat = picked ?? CATS.find((c) => c.value === guessPlaceKind(name))?.value ?? "food";
  const [here, setHere] = useState<Here | null | "wait">("wait");
  const nameRef = useRef<HTMLInputElement>(null);

  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setName("");
      setMemo("");
      setCat(null);
      setHere("wait");
    }
  }
  useEffect(() => {
    if (!open) return;
    let off = false;
    void getHere({ precise: true }).then((h) => !off && setHere(h));
    const t = window.setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 50);
    return () => {
      off = true;
      window.clearTimeout(t);
    };
  }, [open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (here === "wait" || !here || !name.trim()) return;
    create.mutate({
      dayId: null,
      name: name.trim(),
      address: null,
      lat: here.lat,
      lng: here.lng,
      category: cat,
      link: null,
      notes: memo.trim() || null,
      googlePlaceId: null,
    });
    haptic();
    onOpenChange(false);
    show({ variant: "success", title: "날짜 미정으로 모아둠", description: name.trim() });
  }

  return (
    <DraggableSheet open={open} onOpenChange={onOpenChange} title="지금 있는 가게 저장" srDescription="지금 위치를 장소로 저장">
      <form onSubmit={submit} className="mt-3 pb-4 space-y-4">
        <div className="flex items-center justify-between gap-2 text-caption text-[var(--color-text-3)]" role="status">
          {here === "wait" ? "위치 잡는 중…" : here ? `지금 위치를 잡았어 (오차 ${Math.max(1, Math.round(here.accuracy))}m 정도)` : NO_HERE.title}
          {here === null && (
            <button
              type="button"
              onClick={() => {
                setHere("wait");
                void getHere({ precise: true }).then(setHere);
              }}
              className="pressable tap-target font-semibold text-[var(--color-cyan)]"
            >
              다시
            </button>
          )}
        </div>
        <div>
          <Label htmlFor="here-name">이름</Label>
          <Input ref={nameRef} id="here-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="예: 파란 간판 우동집" autoComplete="off" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="종류">
          {CATS.map((c) => (
            <button key={c.value} type="button" role="radio" aria-checked={cat === c.value} onClick={() => setCat(c.value)} className={chipClass(cat === c.value)}>
              {c.label}
            </button>
          ))}
        </div>
        <div>
          <Label htmlFor="here-memo" optional>
            메모
          </Label>
          <Input id="here-memo" value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={300} placeholder="예: 줄 길었음, 저녁에 다시" autoComplete="off" />
        </div>
        <Button type="submit" size="md" full disabled={here === "wait" || !here || !name.trim()}>
          저장
        </Button>
      </form>
    </DraggableSheet>
  );
}
