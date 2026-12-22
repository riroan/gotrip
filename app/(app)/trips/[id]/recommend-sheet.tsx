"use client";

// "거기 어디 좋았어?" — 다녀와서 좋았던 곳을 골라 지도 링크와 같이 보내기.
import { useMemo, useState } from "react";
import { Check, Send, Star } from "lucide-react";
import { DraggableSheet } from "@/components/ui";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { useShareText } from "@/lib/hooks/use-share-text";
import { placeLabel } from "@/lib/place-label";
import { favorites, recommendText } from "@/lib/recommend";
import { cn } from "@/lib/utils";

export function RecommendSheet({ trip, open, onOpenChange }: { trip: TripDetail; open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <DraggableSheet open={open} onOpenChange={onOpenChange} title="좋았던 곳 추천하기" description="보낼 곳을 고르면 지도 링크와 같이 보내 줘">
      <Body trip={trip} onDone={() => onOpenChange(false)} />
    </DraggableSheet>
  );
}

function Body({ trip, onDone }: { trip: TripDetail; onDone: () => void }) {
  const list = useMemo(() => favorites(trip), [trip]);
  // 별 4개 이상은 골라 둔 채로 시작
  const [on, setOn] = useState(() => new Set(list.filter((f) => (f.rating ?? 0) >= 4).map((f) => f.place.id)));
  const [withMemo, setWithMemo] = useState(false);
  const share = useShareText();
  const picks = list.filter((f) => on.has(f.place.id));
  const hasMemo = picks.some((f) => f.memo);
  const toggle = (id: number) =>
    setOn((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  return (
    <div className="mt-3">
      <ul className="divide-y divide-[var(--color-line)]">
        {list.map(({ place, rating, times, memo }) => {
          const checked = on.has(place.id);
          return (
            <li key={place.id}>
              <button type="button" role="checkbox" aria-checked={checked} onClick={() => toggle(place.id)} className="pressable w-full min-h-12 py-2 flex items-center gap-3 text-left">
                <span
                  aria-hidden
                  className={cn(
                    "shrink-0 w-5 h-5 rounded-[var(--radius-xs)] border flex items-center justify-center",
                    checked ? "bg-[var(--color-cyan)] border-[var(--color-cyan)] text-[var(--color-app)]" : "border-[var(--color-line-2)]",
                  )}
                >
                  {checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-body-s font-semibold">{placeLabel(place)}</span>
                  {(memo || times > 1) && (
                    <span className="block truncate text-micro text-[var(--color-text-3)]">{[times > 1 && `${times}번 감`, memo].filter(Boolean).join(" · ")}</span>
                  )}
                </span>
                {rating != null && (
                  <span aria-label={`별점 ${rating}`} className="shrink-0 inline-flex items-center gap-0.5 text-caption text-[var(--color-amber)] tabular-nums">
                    <Star aria-hidden className="w-3.5 h-3.5 fill-current" />
                    {rating}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-[calc(-2rem-env(safe-area-inset-bottom))] -mb-[calc(2rem+env(safe-area-inset-bottom))] z-10 -mx-5 px-5 mt-3 pt-2 pb-[calc(2.75rem+env(safe-area-inset-bottom))] bg-[var(--color-overlay)]">
        {/* 메모엔 혼자 보려고 적은 게 있을 수 있어서 기본은 안 보냄 */}
        {hasMemo && (
          <label className="mb-2 min-h-9 flex items-center gap-2 text-caption text-[var(--color-text-2)]">
            <input type="checkbox" checked={withMemo} onChange={(e) => setWithMemo(e.target.checked)} />
            내가 적은 메모도 같이 보내기
          </label>
        )}
        <button
          type="button"
          disabled={picks.length === 0}
          onClick={() => {
            void share({ title: `${trip.title} — 좋았던 곳`, text: recommendText(trip.title, picks, withMemo), copied: `${picks.length}곳을 복사했어`, copiedDescription: "카톡·메시지에 붙여 넣어" });
            onDone();
          }}
          className="pressable w-full h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] font-semibold disabled:opacity-40"
        >
          <Send aria-hidden className="w-4 h-4" />
          {picks.length ? `${picks.length}곳 보내기` : "보낼 곳을 골라 줘"}
        </button>
      </div>
    </div>
  );
}
