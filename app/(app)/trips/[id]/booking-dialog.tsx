"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { useEffect, useState } from "react";
import {
  useCreateBooking,
  useUpdateBooking,
  useDeleteBooking,
  type BookingKind,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { Button, Input, Textarea, Label, useConfirm } from "@/components/ui";
import { cn } from "@/lib/utils";

type Booking = TripDetail["bookings"][number];

type Mode = { kind: "create" } | { kind: "edit"; item: Booking };

const KIND_OPTIONS: ReadonlyArray<{
  key: BookingKind;
  label: string;
  Icon: typeof PlaneIcon;
}> = [
  { key: "flight", label: "항공편", Icon: PlaneIcon },
  { key: "stay", label: "숙소", Icon: HotelIcon },
  { key: "transport", label: "교통", Icon: TrainIcon },
];

// ISO → datetime-local input value ("YYYY-MM-DDTHH:mm" in local tz).
function isoToLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// datetime-local input value → ISO (UTC).
function localInputToIso(local: string): string {
  return new Date(local).toISOString();
}

// 기본 시작 = 오늘 12:00 (local).
function defaultStartLocal(): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return isoToLocalInput(d.toISOString());
}

export function BookingDialog({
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
  const createMut = useCreateBooking(tripId);
  const updateMut = useUpdateBooking(tripId);
  const deleteMut = useDeleteBooking(tripId);
  const confirm = useConfirm();
  const dragControls = useDragControls();

  const [kind, setKind] = useState<BookingKind>("flight");
  const [title, setTitle] = useState("");
  const [startLocal, setStartLocal] = useState(defaultStartLocal());
  const [endLocal, setEndLocal] = useState<string>("");
  const [location, setLocation] = useState("");
  const [code, setCode] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    if (mode.kind === "create") {
      setKind("flight");
      setTitle("");
      setStartLocal(defaultStartLocal());
      setEndLocal("");
      setLocation("");
      setCode("");
      setNotes("");
    } else {
      const b = mode.item;
      setKind(((b.kind as BookingKind) || "flight"));
      setTitle(b.title);
      setStartLocal(isoToLocalInput(b.startAt));
      setEndLocal(b.endAt ? isoToLocalInput(b.endAt) : "");
      setLocation(b.location ?? "");
      setCode(b.code ?? "");
      setNotes(b.notes ?? "");
    }
  }, [open, mode]);

  const endInvalid =
    endLocal.length > 0 &&
    new Date(endLocal).getTime() < new Date(startLocal).getTime();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || endInvalid) return;
    const payload = {
      kind,
      title: trimmedTitle,
      startAt: localInputToIso(startLocal),
      endAt: endLocal ? localInputToIso(endLocal) : null,
      location: location.trim() || null,
      code: code.trim() || null,
      notes: notes.trim() || null,
    };
    try {
      if (mode.kind === "create") {
        await createMut.mutateAsync(payload);
      } else {
        await updateMut.mutateAsync({ id: mode.item.id, ...payload });
      }
      onOpenChange(false);
    } catch {
      /* toast in hook */
    }
  }

  async function onDelete() {
    if (mode.kind !== "edit") return;
    const ok = await confirm({
      title: `"${mode.item.title}" 예약을 삭제할까?`,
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
            <Dialog.Content asChild onOpenAutoFocus={(e) => e.preventDefault()}>
              <motion.div
                className="fixed z-50 left-0 right-0 bottom-0 max-h-[92dvh] flex flex-col rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)]"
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
                    {isEdit ? "예약 편집" : "새 예약"}
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    {isEdit ? "예약 정보 수정" : "새 예약 추가"}
                  </Dialog.Description>

                  <form onSubmit={submit} className="space-y-5 mt-4">
                    <div>
                      <Label>종류</Label>
                      <div className="flex gap-2">
                        {KIND_OPTIONS.map(({ key, label, Icon }) => {
                          const active = kind === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setKind(key)}
                              className={cn(
                                "pressable tap-target flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-[var(--radius-md)] border transition-colors text-[var(--text-body-s)]",
                                active
                                  ? "border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_18%,transparent)]"
                                  : "border-[var(--color-line-2)] text-[var(--color-text-3)] hover:text-[var(--color-text-2)]",
                              )}
                            >
                              <Icon className="w-4 h-4" />
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="bk-title">제목</Label>
                      <Input
                        id="bk-title"
                        required
                        maxLength={200}
                        autoFocus={!isEdit}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={
                          kind === "flight"
                            ? "ICN → NRT"
                            : kind === "stay"
                              ? "신주쿠 호텔"
                              : "공항철도"
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <Label htmlFor="bk-start">시작</Label>
                        <Input
                          id="bk-start"
                          type="datetime-local"
                          required
                          value={startLocal}
                          onChange={(e) => setStartLocal(e.target.value)}
                        />
                      </div>
                      <div className="min-w-0">
                        <Label htmlFor="bk-end" optional>
                          종료
                        </Label>
                        <Input
                          id="bk-end"
                          type="datetime-local"
                          value={endLocal}
                          onChange={(e) => setEndLocal(e.target.value)}
                          className={
                            endInvalid
                              ? "border-[var(--color-danger)] focus:border-[var(--color-danger)] focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-danger)_18%,transparent)]"
                              : undefined
                          }
                        />
                      </div>
                    </div>
                    {endInvalid && (
                      <p className="text-[var(--text-micro)] text-[var(--color-danger)] -mt-3">
                        종료 시간이 시작보다 빠를 수 없어
                      </p>
                    )}

                    <div>
                      <Label htmlFor="bk-location" optional>
                        장소
                      </Label>
                      <Input
                        id="bk-location"
                        maxLength={300}
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder={
                          kind === "flight"
                            ? "터미널 1"
                            : kind === "stay"
                              ? "주소 또는 지역"
                              : "정류장"
                        }
                      />
                    </div>

                    <div>
                      <Label htmlFor="bk-code" optional>
                        {kind === "flight" ? "편명" : "예약 코드"}
                      </Label>
                      <Input
                        id="bk-code"
                        maxLength={60}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder={kind === "flight" ? "OZ102" : "ABC1234"}
                      />
                    </div>

                    <div>
                      <Label htmlFor="bk-notes" optional>
                        메모
                      </Label>
                      <Textarea
                        id="bk-notes"
                        rows={2}
                        maxLength={2000}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="좌석, 체크인, 기타…"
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
                        disabled={pending || !title.trim() || endInvalid}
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

function PlaneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M2 16l8-3 4-9 2 0 -2 8 6 -2 0 2 -7 3 -1 6 -2 0 -1 -5 -7 2z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HotelIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M3 21V7h11a4 4 0 0 1 4 4v10M3 14h18M7 10h3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrainIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <rect
        x="5"
        y="3"
        width="14"
        height="14"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M5 10h14M9 17l-2 4M15 17l2 4M9 14h.01M15 14h.01"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
