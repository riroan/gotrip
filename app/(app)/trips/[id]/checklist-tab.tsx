"use client";

import { useMemo, useState } from "react";
import {
  useUpdateChecklist, useImportChecklist, useCreateChecklist, useDeleteChecklistWithUndo,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { EmptyState, SwipeRow } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ChecklistDialog } from "./checklist-dialog";
import { haptic } from "@/lib/haptic";
import { useToast } from "@/lib/toast";

type ChecklistItem = TripDetail["checklists"][number];

type Mode = { kind: "create" } | { kind: "edit"; item: ChecklistItem };

export function ChecklistTab({
  tripId,
  items,
}: {
  tripId: number;
  items: ChecklistItem[];
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const updateMut = useUpdateChecklist(tripId);
  const importMut = useImportChecklist(tripId);
  const deleteWithUndo = useDeleteChecklistWithUndo(tripId);

  const total = items.length;
  const done = useMemo(() => items.filter((c) => c.done).length, [items]);
  const ratio = total === 0 ? 0 : done / total;
  const openItems = useMemo(() => items.filter((c) => !c.done), [items]);
  const doneItems = useMemo(() => items.filter((c) => c.done), [items]);
  const [showDone, setShowDone] = useState(true);
  const [keepTyping, setKeepTyping] = useState(false);
  const { show } = useToast();

  // 같이 가는 사람에게 "아직 안 챙긴 것" 위주로 공유 (카카오톡 등)
  async function shareList() {
    const lines = [`준비물 ${done}/${total}`, ...openItems.map((c) => `☐ ${c.text}`)];
    if (doneItems.length > 0) lines.push("", ...doneItems.map((c) => `✓ ${c.text}`));
    const text = lines.join("\n");
    if (navigator.share) {
      try {
        await navigator.share({ title: "준비물", text });
      } catch {
        /* 공유 시트 닫음 */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      show({ variant: "success", title: "준비물 목록을 복사했어" });
    } catch {
      show({ variant: "error", title: "복사 실패" });
    }
  }

  if (total === 0) {
    return (
      <>
        <EmptyState
          title="출발 전 체크리스트를 시작해"
          description="여권, 환전, 짐 등 떠오르는 것부터."
          action={
            <div className="flex flex-col items-center gap-2 w-full max-w-xs">
              {/* 빈 상태에서도 목록과 같은 빠른 추가 — 첫 항목부터 Enter 로 연달아 */}
              <div className="w-full">
                <QuickAdd tripId={tripId} onAdded={() => setKeepTyping(true)} />
                <CommonItems tripId={tripId} items={items} />
              </div>
              <button
                type="button"
                onClick={() => importMut.mutate()}
                disabled={importMut.isPending}
                className="pressable tap-target text-[var(--text-caption)] text-[var(--color-cyan)] underline-offset-4 hover:underline disabled:opacity-50"
              >
                {importMut.isPending ? "가져오는 중…" : "지난 여행에서 가져오기"}
              </button>
            </div>
          }
        />
        <ChecklistDialog
          tripId={tripId}
          open={mode != null}
          onOpenChange={(v) => !v && setMode(null)}
          mode={mode ?? { kind: "create" }}
        />
      </>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-5 pt-3 pb-3 border-b border-[var(--color-line)] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 whitespace-nowrap text-[var(--text-micro)] font-mono tracking-wider uppercase text-[var(--color-text)]">
            {done} / {total} 완료
            {done === total && (
              <CheckIcon className="w-3.5 h-3.5 text-[var(--color-cyan)]" />
            )}
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
          <button
            type="button"
            onClick={shareList}
            aria-label="준비물 목록 공유"
            className="pressable tap-target px-2 py-1 text-[var(--text-micro)] text-[var(--color-text-3)] hover:text-[var(--color-text)]"
          >
            공유
          </button>
          <button
            type="button"
            onClick={() => importMut.mutate()}
            disabled={importMut.isPending}
            aria-label="지난 여행 체크리스트 가져오기"
            className="pressable tap-target px-2 py-1 text-[var(--text-micro)] text-[var(--color-text-3)] hover:text-[var(--color-text)] disabled:opacity-50"
          >
            {importMut.isPending ? "가져오는 중…" : "가져오기"}
          </button>
          <button
            type="button"
            onClick={() => setMode({ kind: "create" })}
            className="pressable tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_18%,transparent)] text-[var(--text-micro)] font-mono tracking-wider uppercase"
          >
            <PlusIcon className="w-3 h-3" /> 추가
          </button>
          </div>
        </div>
        <div className="h-[2px] rounded-full bg-[color-mix(in_oklab,var(--color-cyan)_30%,transparent)] overflow-hidden">
          <div
            className="h-full bg-[var(--color-cyan)] transition-[width]"
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      </div>

      <div className="px-5 pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-2">
        {/* 빈 화면에서 첫 항목을 추가하면 목록 화면으로 바뀌며 입력칸이 새로 생김 → 포커스 이어받기 */}
        <QuickAdd tripId={tripId} autoFocus={keepTyping} />
        <CommonItems tripId={tripId} items={items} />
        {openItems.map((item) => (
          <ChecklistRow
            key={item.id}
            item={item}
            onToggle={() => {
              haptic();
              updateMut.mutate({ id: item.id, done: !item.done });
            }}
            onEdit={() => setMode({ kind: "edit", item })}
                  onDelete={() => deleteWithUndo(item.id, item.text)}
          />
        ))}
        {/* 완료 항목은 아래로 모음 (Google Keep·Things 패턴) — 남은 것에 집중, 접기 가능 */}
        {doneItems.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowDone((v) => !v)}
              aria-expanded={showDone}
              className="pressable tap-target self-start mt-3 mb-0.5 inline-flex items-center gap-1.5 text-[var(--text-caption)] font-semibold text-[var(--color-text-3)] hover:text-[var(--color-text)]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className={cn("w-3.5 h-3.5 transition-transform", showDone && "rotate-90")}
                aria-hidden
              >
                <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              완료 {doneItems.length}
            </button>
            {showDone &&
              doneItems.map((item) => (
                <ChecklistRow
                  key={item.id}
                  item={item}
                  onToggle={() => updateMut.mutate({ id: item.id, done: !item.done })}
                  onEdit={() => setMode({ kind: "edit", item })}
                  onDelete={() => deleteWithUndo(item.id, item.text)}
                />
              ))}
          </>
        )}
      </div>

      <ChecklistDialog
        tripId={tripId}
        open={mode != null}
        onOpenChange={(v) => !v && setMode(null)}
        mode={mode ?? { kind: "create" }}
      />
    </div>
  );
}

// 자주 챙기는 준비물 — 탭 한 번으로 추가, 이미 있는 건 숨김 (다 있으면 줄 자체가 사라짐).
const COMMON_ITEMS = ["여권", "충전기·보조배터리", "eSIM·유심", "환전·카드", "멀티 어댑터", "상비약", "여행자 보험"];

function CommonItems({ tripId, items }: { tripId: number; items: ChecklistItem[] }) {
  const createMut = useCreateChecklist(tripId);
  // "충전기" 가 이미 있으면 "충전기·보조배터리" 도 숨김 — 칩의 키워드 중 하나라도 들어간 항목이 있으면 있는 것으로
  const texts = items.map((c) => c.text.toLowerCase());
  const left = COMMON_ITEMS.filter(
    (t) => !t.split("·").some((kw) => texts.some((x) => x.includes(kw.toLowerCase()))),
  );
  if (left.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-1" aria-label="자주 챙기는 것">
      {left.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => createMut.mutate({ text: t })}
          className="pressable tap-target px-2.5 h-7 rounded-[var(--radius-pill)] text-[var(--text-micro)] border border-dashed border-[var(--color-line-2)] text-[var(--color-text-3)] hover:text-[var(--color-text)]"
        >
          + {t}
        </button>
      ))}
    </div>
  );
}

// 목록 위 인라인 빠른 추가 (Todoist·Things) — Enter 로 연달아 추가, 시트 안 열고 포커스 유지.
// 오프라인이어도 낙관적 추가 + 대기열.
function QuickAdd({
  tripId,
  autoFocus,
  onAdded,
}: {
  tripId: number;
  autoFocus?: boolean;
  onAdded?: () => void;
}) {
  const createMut = useCreateChecklist(tripId);
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        createMut.mutate({ text: t });
        setText("");
        onAdded?.();
      }}
      className="flex items-center gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--color-line-2)] px-3 focus-within:border-[var(--color-cyan)]"
    >
      <PlusIcon className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="빠르게 추가 (Enter)"
        enterKeyHint="enter"
        aria-label="체크리스트 빠른 추가"
        autoFocus={autoFocus}
        maxLength={200}
        // 포커스 표시는 바깥 틀(focus-within cyan)이 담당 — 전역 focus ring 이 겹쳐 보이지 않게
        className="flex-1 min-w-0 h-11 bg-transparent outline-none focus-visible:shadow-none text-[var(--text-body)] placeholder:text-[var(--color-text-4)]"
      />
    </form>
  );
}

function ChecklistRow({
  item,
  onToggle,
  onEdit,
  onDelete,
}: {
  item: ChecklistItem;
  onToggle: () => void;
  onEdit: () => void;
  // 왼쪽으로 밀어 삭제 (되돌리기 토스트)
  onDelete: () => void;
}) {
  return (
    <SwipeRow
      className="rounded-[var(--radius-md)]"
      overlap={12}
      actions={
        <button
          type="button"
          onClick={onDelete}
          aria-label={`${item.text} 삭제`}
          className="pressable w-full h-full flex items-center justify-center bg-[var(--color-danger)] text-[var(--color-app)]"
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
            <path
              d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      }
    >
    <div className="group flex items-center gap-3 rounded-l-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-line-2)] transition-colors">
      <button
        type="button"
        onClick={onToggle}
        className="pressable tap-target shrink-0 pl-3 py-2.5 flex items-center"
        aria-label={item.done ? "완료 취소" : "완료"}
        aria-pressed={item.done}
      >
        <span
          className={cn(
            "w-5 h-5 rounded-[var(--radius-sm)] border-[1.5px] flex items-center justify-center transition-colors",
            item.done
              ? "bg-[var(--color-cyan)] border-[var(--color-cyan)]"
              : "border-[var(--color-line-2)] bg-transparent",
          )}
        >
          {item.done && (
            <CheckIcon className="w-3 h-3 text-[var(--color-app)]" strokeWidth={3} />
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={onEdit}
        className="pressable flex-1 text-left py-2.5 pr-3 min-h-[44px]"
      >
        <span
          className={cn(
            "text-[var(--text-body)]",
            item.done
              ? "line-through text-[var(--color-text-3)]"
              : "text-[var(--color-text)]",
          )}
        >
          {item.text}
        </span>
      </button>
    </div>
    </SwipeRow>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className ?? "w-4 h-4"} aria-hidden>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon({
  className,
  strokeWidth = 2,
}: {
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M5 12l5 5L20 7"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
