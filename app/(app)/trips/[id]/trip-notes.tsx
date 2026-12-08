"use client";

// 여행 메모 — 와이파이 비번·비상 연락처·대사관 번호처럼 여행 내내 꺼내 보는 것.
// 헤더에 첫 줄만, 탭하면 펼쳐서 읽기/편집. 링크·전화번호는 iOS 가 자동 인식하도록 텍스트 그대로.
import { useState } from "react";
import { useUpdateTripNotes } from "@/lib/hooks/use-trip-data";
import { cn } from "@/lib/utils";

export function TripNotes({ tripId, notes }: { tripId: number; notes: string | null }) {
  const mut = useUpdateTripNotes(tripId);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const firstLine = notes?.split("\n").find((l) => l.trim())?.trim();

  function startEdit() {
    setDraft(notes ?? "");
    setEditing(true);
    setOpen(true);
  }
  function save() {
    const next = draft.trim() || null;
    if (next !== (notes ?? null)) mut.mutate(next);
    setEditing(false);
  }

  if (!notes && !editing) {
    return (
      <button
        type="button"
        onClick={startEdit}
        className="pressable tap-target mt-2 text-[var(--text-micro)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)]"
      >
        + 여행 메모 (와이파이·비상 연락처 등)
      </button>
    );
  }

  return (
    <div className="mt-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)]">
      {!editing && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="pressable w-full flex items-center gap-2 px-3 py-2 text-left"
        >
          <span aria-hidden>📝</span>
          <span className={cn("flex-1 min-w-0 text-[var(--text-caption)]", !open && "truncate")}>
            {open ? "여행 메모" : firstLine}
          </span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className={cn("w-3.5 h-3.5 shrink-0 text-[var(--color-text-3)] transition-transform", open && "rotate-180")}
            aria-hidden
          >
            <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {open && !editing && (
        <div className="px-3 pb-2.5">
          <p className="whitespace-pre-wrap break-words text-[var(--text-body-s)] select-text">{notes}</p>
          <button
            type="button"
            onClick={startEdit}
            className="pressable tap-target mt-2 text-[var(--text-micro)] text-[var(--color-cyan)]"
          >
            편집
          </button>
        </div>
      )}
      {editing && (
        <div className="p-2.5">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            maxLength={5000}
            autoFocus
            aria-label="여행 메모"
            placeholder={"와이파이: …\n숙소 연락처: …\n대사관: …"}
            className="w-full rounded-[var(--radius-sm)] bg-[var(--color-app)] border border-[var(--color-line)] px-2.5 py-2 text-[var(--text-body-s)] outline-none focus:border-[var(--color-cyan)] resize-none"
          />
          <div className="mt-1.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="pressable tap-target px-2.5 h-8 text-[var(--text-caption)] text-[var(--color-text-3)]"
            >
              취소
            </button>
            <button
              type="button"
              onClick={save}
              className="pressable tap-target px-3 h-8 rounded-[var(--radius-sm)] bg-[var(--color-cyan)] text-[var(--color-app)] text-[var(--text-caption)] font-semibold"
            >
              저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
