"use client";

// 여행 기록 v2 Stage 2 — Day 단위 일기.
// design: ~/.gstack/projects/gotrip/riroan-main-design-20260430-174507.md (Stage 2)
// - 빈 상태 = pill 만 ("📔 오늘 일기"). 입력 있으면 첫 줄 미리보기 + ▼.
// - 펼치면 textarea (auto-resize), debounce 600ms 후 PATCH.
// - 저장 indicator 잠깐 뜸 ("저장됨 ✓").
// - source of truth = trip cache (day.notes). 로컬 입력 중엔 controlled local state 로 cursor 보존.

import { Check, ChevronDown, NotebookPen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useUpdateDayNotes } from "@/lib/hooks/use-trip-data";

type Props = {
  tripId: number;
  dayId: number;
  notes: string | null;
};

export function DayJournal({ tripId, dayId, notes }: Props) {
  const mut = useUpdateDayNotes(tripId);
  // 펼침 상태 — 일기 있으면 기본 펼침, 없으면 접힘 (시각 잡음 최소화).
  const [open, setOpen] = useState(() => (notes ?? "").length > 0);
  // 로컬 입력 — debounce 중 cache 가 변해도 cursor 안 잃게.
  const [draft, setDraft] = useState(notes ?? "");
  const [savedRecently, setSavedRecently] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // notes 가 외부에서 바뀌었고 (다른 기기·서버 갱신), 로컬 draft 와 다르고, focus 안 잡혀있을 때만 동기화.
  // focus 중이면 사용자가 편집 중이니 안 덮음.
  useEffect(() => {
    const incoming = notes ?? "";
    const focused = document.activeElement === textareaRef.current;
    if (!focused && draft !== incoming) {
      setDraft(incoming);
    }
    // draft 의존 안 함 — 외부 변경만 trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes]);

  // textarea height auto-resize
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || !open) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, open]);

  function scheduleSave(value: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const next = value.length === 0 ? null : value;
      const current = notes ?? "";
      if ((next ?? "") === current) return; // no-op
      mut.mutate(
        { id: dayId, notes: next },
        {
          onSuccess: () => {
            setSavedRecently(true);
            window.setTimeout(() => setSavedRecently(false), 1200);
          },
        },
      );
    }, 600);
  }

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const v = e.target.value;
    setDraft(v);
    scheduleSave(v);
  }

  function handleBlur() {
    // blur 시 즉시 flush (debounce 대기 중인 거 강제 발사)
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const next = draft.length === 0 ? null : draft;
    const current = notes ?? "";
    if ((next ?? "") === current) return;
    mut.mutate(
      { id: dayId, notes: next },
      {
        onSuccess: () => {
          setSavedRecently(true);
          window.setTimeout(() => setSavedRecently(false), 1200);
        },
      },
    );
  }

  // 쓰다가 바로 앱을 내리면(iOS 는 blur 가 안 올 때가 있음) 600ms 대기 중인 글이 날아감 →
  // 화면이 숨겨지는 순간 대기 중인 저장을 바로 보냄
  const flushRef = useRef(handleBlur);
  useEffect(() => {
    flushRef.current = handleBlur;
  });
  useEffect(() => {
    function onHide() {
      if (document.visibilityState === "hidden" && debounceRef.current) flushRef.current();
    }
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // 빈 상태 + 접힘 = 작은 pill 만. 첫 줄 미리보기는 입력 있을 때만.
  const hasContent = (notes ?? "").length > 0;
  const preview = hasContent ? (notes ?? "").split("\n")[0] : "";

  return (
    <div className="px-1 mt-1 mb-1.5">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "tap-target w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-[var(--radius-md)] border border-dashed transition-colors",
            "border-[var(--color-line)] hover:border-[var(--color-line-2)]",
            hasContent
              ? "text-[var(--color-text-2)]"
              : "text-[var(--color-text-4)]",
          )}
          aria-label={hasContent ? "오늘 일기 펼치기" : "오늘 일기 추가"}
          aria-expanded={false}
        >
          <NotebookPen aria-hidden className="w-4 h-4 shrink-0" />
          {hasContent ? (
            <span className="flex-1 min-w-0 truncate text-body-s">
              {preview}
            </span>
          ) : (
            <span className="flex-1 text-caption tracking-wider uppercase font-mono">
              오늘 일기
            </span>
          )}
          <ChevronDown aria-hidden className="w-4 h-4 text-[var(--color-text-4)]" />
        </button>
      ) : (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-2">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-caption tracking-wider uppercase font-mono text-[var(--color-text-3)] flex items-center gap-1.5">
              <NotebookPen aria-hidden className="w-4 h-4 shrink-0" /> 오늘 일기
            </span>
            <span className="flex items-center gap-2">
              {savedRecently && (
                <span
                  className="text-micro font-mono text-[var(--color-ok)] inline-flex items-center gap-0.5"
                  aria-live="polite"
                >
                  <Check aria-hidden className="w-3.5 h-3.5" /> 저장됨
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  // 접기 전에 draft flush
                  handleBlur();
                  setOpen(false);
                }}
                aria-label="일기 접기"
                className="tap-target text-[var(--color-text-4)] hover:text-[var(--color-text-2)] text-caption px-1"
              >
                ▴
              </button>
            </span>
          </div>
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={handleChange}
            onBlur={handleBlur}
            placeholder="오늘 본 것·먹은 것·기억나는 거…"
            rows={3}
            className={cn(
              "w-full bg-transparent text-body-s text-[var(--color-text)] resize-none outline-none",
              "placeholder:text-[var(--color-text-4)] leading-relaxed",
            )}
            // iOS 자동 zoom 방지는 globals.css 의 모바일 input 16px 강제로 처리됨.
          />
        </div>
      )}
    </div>
  );
}
