"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { useEffect, useState } from "react";
import {
  useCreateChecklist,
  useUpdateChecklist,
  useDeleteChecklist,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { Button, Input, Label, useConfirm } from "@/components/ui";

type ChecklistItem = TripDetail["checklists"][number];

type Mode = { kind: "create" } | { kind: "edit"; item: ChecklistItem };

export function ChecklistDialog({
  tripId,
  open,
  onOpenChange,
  mode,
}: {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: Mode;
}) {
  const isEdit = mode.kind === "edit";
  const createMut = useCreateChecklist(tripId);
  const updateMut = useUpdateChecklist(tripId);
  const deleteMut = useDeleteChecklist(tripId);
  const confirm = useConfirm();
  const dragControls = useDragControls();

  const [text, setText] = useState("");

  useEffect(() => {
    if (!open) return;
    setText(mode.kind === "edit" ? mode.item.text : "");
  }, [open, mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    try {
      if (mode.kind === "create") {
        await createMut.mutateAsync({ text: trimmed });
      } else {
        await updateMut.mutateAsync({ id: mode.item.id, text: trimmed });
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
      await deleteMut.mutateAsync(mode.item.id);
      onOpenChange(false);
    } catch {
      /* toast */
    }
  }

  const pending =
    createMut.isPending || updateMut.isPending || deleteMut.isPending;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div
                className="fixed z-50 left-0 right-0 bottom-0 max-h-[80dvh] flex flex-col rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)]"
                style={{ boxShadow: "var(--shadow-float)" }}
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 280 }}
                drag="y"
                dragControls={dragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.2 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 600)
                    onOpenChange(false);
                }}
              >
                <div
                  onPointerDown={(e) => dragControls.start(e)}
                  className="shrink-0 flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing touch-none"
                  style={{ touchAction: "none" }}
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--color-text-4)]" />
                </div>

                <div
                  style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 2rem)" }}
                  className="px-5 overflow-y-auto flex-1"
                >
                  <Dialog.Title className="text-[var(--text-title)] font-bold">
                    {isEdit ? "체크리스트 편집" : "새 체크리스트"}
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    {isEdit ? "할 일 텍스트 수정" : "새 할 일 추가"}
                  </Dialog.Description>

                  <form onSubmit={submit} className="space-y-4 mt-4">
                    <div>
                      <Label htmlFor="cl-text">할 일</Label>
                      <Input
                        id="cl-text"
                        autoFocus
                        required
                        maxLength={200}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="여권, 환전, 충전기..."
                      />
                    </div>

                    <div className="flex gap-2 pt-2">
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
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
