"use client";

// 지도에서 가게 찾기 — 전체 지도 위 칩(라멘·카페…)이나 직접 입력으로, 지금 보이는 지도 범위에서 찾아
// 핀으로 찍고 그 자리에서 일정에 넣기. 칩을 누를 때만 검색 (Places Text Search 1회 과금).
import { AdvancedMarker, useMap } from "@vis.gl/react-google-maps";
import { useEffect, useRef, useState } from "react";
import { RotateCw, Search, X } from "lucide-react";
import { inferCategory, usePlacesAutocomplete, type KeywordResult } from "@/lib/hooks/use-places-autocomplete";
import { useCreatePlace } from "@/lib/hooks/trip-data/places";
import { nearbyKeywordsFor } from "@/lib/nearby-keywords";
import { useToast } from "@/lib/toast";
import { chipClass } from "@/components/ui";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

type Req = { q: string; n: number };

// MapView 가 pins 는 <GMap> 안에, overlay 는 지도 위에 그림 (useMap 은 GMap 안에서만 동작).
export function useStoreSearch(trip: TripDetail, dayIdx: number | "all", top: string) {
  const [req, setReq] = useState<Req | null>(null);
  const [results, setResults] = useState<KeywordResult[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sel, setSel] = useState<KeywordResult | null>(null);
  const [text, setText] = useState("");
  const create = useCreatePlace(trip.id);
  const { show } = useToast();
  const loading = req != null && results == null;
  const row = useRef<HTMLDivElement>(null);
  const run = (q: string) => {
    if (!q.trim()) return;
    // 칩 줄을 오른쪽으로 밀어 놓고 눌러도 결과 칩(맨 앞)이 보이게
    row.current?.scrollTo({ left: 0 });
    setSel(null);
    setResults(null);
    setFailed(false);
    setReq({ q: q.trim(), n: Date.now() });
  };
  const clear = () => {
    setReq(null);
    setResults(null);
    setSel(null);
    setText("");
  };
  const day = dayIdx === "all" ? null : trip.days[dayIdx];
  // 체인점은 지점마다 이름이 같을 때가 많음 — 구글 장소 번호로, 번호 없이 적어 둔 곳만 이름으로
  const has = (r: KeywordResult) => trip.places.some((p) => (p.googlePlaceId ? p.googlePlaceId === r.placeId : p.name === r.name));
  const glass = { background: "color-mix(in oklab, var(--color-app) 90%, transparent)" };

  const pins = (
    <StorePins req={req} onResults={(r) => {
        setFailed(r == null);
        setResults(r ?? []);
      }} results={results ?? []} selId={sel?.placeId ?? null} onSelect={setSel} />
  );

  const overlay = (
    <>
      <div
        ref={row}
        role="group"
        aria-label="지도에서 가게 찾기"
        className="absolute left-0 right-0 px-3 flex gap-1.5 overflow-x-auto scrollbar-hidden"
        style={{ top }}
      >
        {req ? (
          <button type="button" onClick={clear} className={chipClass(true, "shrink-0 backdrop-blur inline-flex items-center gap-1")} style={glass}>
            <X aria-hidden className="w-3.5 h-3.5" />
            {loading ? `'${req.q}' 찾는 중…` : `'${req.q}' ${results!.length > 0 ? `${results!.length}곳` : failed ? "— 연결을 확인해 줘" : "— 이 근처엔 없어"}`}
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(text);
            }}
            className="shrink-0 flex items-center gap-1 h-8 pl-2.5 pr-1 rounded-[var(--radius-pill)] border border-[var(--color-line-2)] backdrop-blur"
            style={glass}
          >
            <Search aria-hidden className="w-3.5 h-3.5 text-[var(--color-text-3)]" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="가게 찾기"
              aria-label="지도에서 찾을 가게·메뉴"
              enterKeyHint="search"
              // 16px — iOS 가 입력칸에 포커스할 때 화면을 확대하지 않게
              className="w-[5.5rem] bg-transparent outline-none text-[16px] placeholder:text-[var(--color-text-4)]"
            />
          </form>
        )}
        {req && !loading && (
          <button type="button" onClick={() => run(req.q)} className={chipClass(false, "shrink-0 backdrop-blur inline-flex items-center gap-1")} style={glass}>
            <RotateCw aria-hidden className="w-3.5 h-3.5" />
            여기서 다시
          </button>
        )}
        {nearbyKeywordsFor(trip.timezone)
          .filter((k) => k !== req?.q)
          .map((k) => (
            <button key={k} type="button" onClick={() => run(k)} className={chipClass(false, "shrink-0 backdrop-blur")} style={glass}>
              {k}
            </button>
          ))}
      </div>

      {sel && (
        <div
          className="on-overlay absolute rounded-[var(--radius-lg)] bg-[var(--color-overlay)] border border-[var(--color-line-2)] p-3 flex items-center gap-3"
          style={{
            boxShadow: "var(--shadow-float)",
            bottom: "calc(env(safe-area-inset-bottom) + 12px)",
            left: "calc(env(safe-area-inset-left) + 12px)",
            right: "calc(env(safe-area-inset-right) + 12px)",
          }}
        >
          <div className="flex-1 min-w-0">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sel.name)}&query_place_id=${encodeURIComponent(sel.placeId)}`}
              target="_blank"
              rel="noreferrer"
              className="block text-body-s font-semibold truncate underline decoration-[var(--color-line-2)] underline-offset-2"
            >
              {sel.name}
            </a>
            <div className="text-micro text-[var(--color-text-3)] truncate tabular-nums">
              {sel.rating != null && (
                <span className="text-[var(--color-amber)]">
                  ★{sel.rating.toFixed(1)}
                  {sel.ratingCount != null && ` (${sel.ratingCount.toLocaleString()})`}
                </span>
              )}
              {sel.openNow != null && (
                <span className={sel.openNow ? "text-[var(--color-ok)]" : "text-[var(--color-danger)]"}>
                  {sel.rating != null && " · "}
                  {sel.openNow ? "영업 중" : "영업 종료"}
                </span>
              )}
              {sel.address && ` · ${sel.address}`}
            </div>
          </div>
          {has(sel) ? (
            <span className="shrink-0 text-caption text-[var(--color-text-3)]">담음</span>
          ) : (
            <button
              type="button"
              onClick={() => {
                create.mutate({
                  dayId: day?.id ?? null,
                  name: sel.name,
                  address: sel.address,
                  lat: sel.lat,
                  lng: sel.lng,
                  category: inferCategory(sel.types, sel.name),
                  link: null,
                  googlePlaceId: sel.placeId,
                });
                show({ variant: "success", title: `${sel.name} — ${day ? `Day ${(dayIdx as number) + 1} 에 넣었어` : "날짜 미정에 담았어"}` });
                setSel(null);
              }}
              className="pressable tap-target shrink-0 h-9 px-3 rounded-[var(--radius-pill)] bg-[var(--color-cyan)] text-[var(--color-app)] text-caption font-semibold whitespace-nowrap"
            >
              {day ? `Day ${(dayIdx as number) + 1} 에 넣기` : "날짜 미정에 담기"}
            </button>
          )}
          <button type="button" aria-label="닫기" onClick={() => setSel(null)} className="pressable tap-target shrink-0 -mr-1 text-[var(--color-text-3)]">
            <X aria-hidden className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );

  return { pins, overlay, active: sel != null, searching: req != null };
}

function StorePins({
  req,
  results,
  onResults,
  selId,
  onSelect,
}: {
  req: Req | null;
  results: KeywordResult[];
  onResults: (r: KeywordResult[] | null) => void;
  selId: string | null;
  onSelect: (r: KeywordResult) => void;
}) {
  const map = useMap();
  const { findByKeyword, ready } = usePlacesAutocomplete();

  useEffect(() => {
    if (!req || !map || !ready) return;
    let stale = false;
    void findByKeyword(req.q, { bounds: map.getBounds()?.toJSON() ?? null }).then((r) => {
      if (!stale) onResults(r);
    });
    return () => {
      stale = true;
    };
    // req.n 이 바뀔 때만 (같은 검색어 다시 누르기 포함) — 지도를 움직였다고 다시 과금되지 않게
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req?.n, map, ready]);

  return (
    <>
      {results.map((r) => {
        const active = r.placeId === selId;
        return (
          <AdvancedMarker key={r.placeId} position={r} title={r.name} zIndex={active ? 20 : 5} onClick={() => onSelect(r)}>
            <span
              className="flex items-center justify-center rounded-full border-2 text-[11px] font-bold tabular-nums transition-transform"
              style={{
                minWidth: 32,
                height: 32,
                padding: "0 5px",
                background: "#ffffff",
                color: "#0a111e",
                borderColor: active ? "#5eebdb" : "#0a111e",
                transform: active ? "scale(1.25)" : undefined,
              }}
            >
              {r.rating != null ? r.rating.toFixed(1) : "•"}
            </span>
          </AdvancedMarker>
        );
      })}
    </>
  );
}
