"use client";

import { useState } from "react";
import {
  useCreateChecklist,
  useUpdateChecklist,
  useDeleteChecklist,
  type TripDetail,
  settleUnlessOffline,
  isBusy,
} from "@/lib/hooks/use-trip-data";
import {
  Button,
  Input,
  Label,
  useConfirm,
  DraggableSheet,
} from "@/components/ui";

type ChecklistItem = TripDetail["checklists"][number];

type Mode = { kind: "create" } | { kind: "edit"; item: ChecklistItem };

export function ChecklistDialog({
  tripId,
  open,
  onOpenChange,
  mode,
  category = null,
}: {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: Mode;
  /** 새로 넣을 목록 — "buy" 면 살 것 */
  category?: string | null;
}) {
  const buy = (mode.kind === "edit" ? mode.item.category : category) === "buy";
  const isEdit = mode.kind === "edit";
  const createMut = useCreateChecklist(tripId);
  const updateMut = useUpdateChecklist(tripId);
  const deleteMut = useDeleteChecklist(tripId);
  const confirm = useConfirm();

  const [text, setText] = useState("");

  // 시트가 열리는 순간에만 폼을 초기화 (React 권장 "prop 변화 시 state 조정" 패턴 — 렌더 중
  // 이전 값과 비교). effect 로 하면 렌더가 한 번 더 돌고, 열린 동안 백그라운드 refetch 로
  // item 이 바뀔 때마다 입력 중인 값이 덮어써졌음.
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setText(mode.kind === "edit" ? mode.item.text : "");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    try {
      if (mode.kind === "create") {
        await settleUnlessOffline(createMut.mutateAsync({ text: trimmed, category }));
      } else {
        await settleUnlessOffline(updateMut.mutateAsync({ id: mode.item.id, text: trimmed }));
      }
      onOpenChange(false);
    } catch {
      /* toast in hook */
    }
  }

  async function onDelete() {
    if (mode.kind !== "edit") return;
    const ok = await confirm({
      title: `"${mode.item.text}" 을 삭제할까?`,
      confirmLabel: "삭제",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await settleUnlessOffline(deleteMut.mutateAsync(mode.item.id));
      onOpenChange(false);
    } catch {
      /* toast */
    }
  }

  // paused(오프라인 대기) 는 busy 아님 — 시트 재오픈 시 버튼이 잠기지 않게.
  const pending = isBusy(createMut) || isBusy(updateMut) || isBusy(deleteMut);

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      maxHeightDvh={80}
      draft={text.trim()}
      busy={pending}
      title={buy ? (isEdit ? "살 것 편집" : "새 살 것") : isEdit ? "준비물 편집" : "새 준비물"}
      srDescription={isEdit ? "할 일 텍스트 수정" : "새 할 일 추가"}
    >
      <form onSubmit={submit} className="space-y-4 mt-4">
        <div>
          <Label htmlFor="cl-text">{buy ? "살 것" : "준비물·할 일"}</Label>
          <Input
            id="cl-text"
            autoFocus
            required
            maxLength={200}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={buy ? "예: 우유, 세제" : "예: 여권, 환전, 충전기"}
          />
        </div>

        <div className="sticky bottom-[calc(-2rem-env(safe-area-inset-bottom))] -mb-[calc(2rem+env(safe-area-inset-bottom))] z-10 -mx-5 px-5 pt-2 pb-[calc(2.75rem+env(safe-area-inset-bottom))] bg-[var(--color-overlay)] flex gap-2 pt-2">
          {isEdit && (
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={onDelete}
              disabled={pending}
            >
              삭제
            </Button>
          )}
          <Button
            type="submit"
            size="md"
            disabled={pending || !text.trim()}
            className="flex-1"
          >
            {pending ? "저장 중…" : isEdit ? "저장" : "추가"}
          </Button>
        </div>
      </form>
    </DraggableSheet>
  );
}
