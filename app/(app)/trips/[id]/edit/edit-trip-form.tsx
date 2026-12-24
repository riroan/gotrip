"use client";

import { actionErrorMessage, isNextControlFlow, safeAction } from "@/lib/safe-action";
import { useToast } from "@/lib/toast";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  updateTripAction,
  deleteTripByIdAction,
  duplicateTripAction,
  type TripUpdateState,
} from "../../actions";
import { dayCountInclusive } from "@/lib/day-count";
import { dayMoves, defaultDateMode, overlapDays, type DateMode } from "@/lib/trip-dates";
import { addDaysUtc } from "@/lib/day-count";
import { formatDayMarker } from "@/lib/trip-helpers";
import { Button, Input, Label, DateRangePreview, useConfirm } from "@/components/ui";
import { CoverColorPicker, TimezoneField } from "../../trip-form-fields";
import { TRIP_COLOR_PRESETS } from "@/lib/brand-colors";



const initial: TripUpdateState = { error: null };

type Props = {
  trip: {
    id: number;
    title: string;
    startDate: string;
    endDate: string;
    timezone: string;
    coverColor: string | null;
    dayCount: number;
    assignedDayItemCount: number;
    itemsPerDay: number[];
    /** Day 순서별 하루 이름 — 없어지는 날의 이름을 알려 주려고 */
    titlePerDay: (string | null)[];
    stayCheckout: string | null;
    /** 정해 둔 날 하나 (Day 번호는 0부터) */
    sample: { order: number; name: string } | null;
  };
};

export function EditTripForm({ trip }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const { show } = useToast();
  const [state, formAction, pending] = useActionState(
    (prev: TripUpdateState, fd: FormData) => safeAction(prev, () => updateTripAction(prev, fd)),
    initial,
  );
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate);
  const [timezone, setTimezone] = useState(trip.timezone);
  // 제어 입력 — 저장 오류가 나도 고친 제목·색이 원래 값으로 돌아가지 않게 (React 19 폼 리셋)
  const [title, setTitle] = useState(trip.title);
  const [coverColor, setCoverColor] = useState(trip.coverColor ?? TRIP_COLOR_PRESETS[0]);
  const [deleting, setDeleting] = useState(false);

  const nextDayCount =
    startDate && endDate && startDate <= endDate
      ? dayCountInclusive(startDate, endDate)
      : 0;
  const old = { start: trip.startDate, count: trip.dayCount };
  const next = { start: startDate, count: nextDayCount };
  // 시작일이 바뀌면 정해 둔 일정을 날짜 그대로 둘지, Day 순서대로 옮길지
  const [modeChoice, setModeChoice] = useState<DateMode | null>(null);
  const valid = nextDayCount > 0;
  const askMode = valid && startDate !== trip.startDate && !!trip.sample && overlapDays(old, next) > 0;
  const dateMode = (askMode && modeChoice) || (valid ? defaultDateMode(old, next) : "shift");
  const { by, dropped } = valid ? dayMoves(old, next, dateMode) : { by: 0, dropped: [] };
  const dayText = (start: string, order: number) => formatDayMarker(addDaysUtc(start, order));
  const movingCount = dropped.reduce((a, o) => a + (trip.itemsPerDay[o] ?? 0), 0);
  const goneTitles = dropped.flatMap((o) => (trip.titlePerDay[o] ? [`${dayText(trip.startDate, o)} ${trip.titlePerDay[o]}`] : []));
  const goneText = (() => {
    const label = (o: number) => (dateMode === "keep" ? dayText(trip.startDate, o) : `Day ${o + 1}`);
    if (dropped.length === 0) return "";
    // 앞뒤가 같이 없어지면 두 토막
    const cut = dropped.findIndex((o, i) => i > 0 && o !== dropped[i - 1] + 1);
    const parts = cut < 0 ? [dropped] : [dropped.slice(0, cut), dropped.slice(cut)];
    return parts.map((p) => (p.length > 1 ? `${label(p[0])}–${label(p[p.length - 1])}` : label(p[0]))).join(", ");
  })();
  // 잘리는 일정 처리 — 몇 곳 안 되면 마지막 날로, 많으면(한 달 살기 열흘치) 한 날에 몰리지 않게 날짜 미정으로
  const [shrinkChoice, setShrinkChoice] = useState<"last" | "unassigned" | null>(null);
  const shrinkMode = shrinkChoice ?? (movingCount >= 4 ? "unassigned" : "last");

  // 복제 → 새 여행 편집 화면으로 이동 (날짜부터 고치게). 서버 액션의 redirect 는 throw 로 전파.
  const [duplicating, setDuplicating] = useState(false);
  async function onDuplicate() {
    setDuplicating(true);
    try {
      await duplicateTripAction(trip.id);
    } catch (e) {
      if (isNextControlFlow(e)) throw e;
      setDuplicating(false);
      show({ variant: "error", title: "복제 실패", description: actionErrorMessage() });
    }
  }

  async function onDelete() {
    const ok = await confirm({
      title: `"${trip.title}" 여행을 삭제할까?`,
      description:
        trip.assignedDayItemCount > 0
          ? `일정 ${trip.assignedDayItemCount}개를 포함해 장소·예약·준비물·경비가 모두 사라져. 되돌릴 수 없어.`
          : "일정·장소·예약·준비물·경비가 모두 사라져. 되돌릴 수 없어.",
      confirmLabel: "삭제",
      tone: "danger",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteTripByIdAction(trip.id);
    } catch (e) {
      if (isNextControlFlow(e)) throw e;
      setDeleting(false);
      show({ variant: "error", title: "삭제 실패", description: actionErrorMessage() });
    }
  }

  return (
    <form
      action={formAction}
      className="space-y-6"
      data-dirty={title !== trip.title || startDate !== trip.startDate || endDate !== trip.endDate || timezone !== trip.timezone || coverColor !== (trip.coverColor ?? TRIP_COLOR_PRESETS[0]) || undefined}
    >
      <input type="hidden" name="id" value={trip.id} />

      <section>
        <Label htmlFor="title">제목</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={100}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </section>

      <section>
        {/* 2열 유지. min-w-0 덕분에 type=date 네이티브 picker 의 intrinsic min-width 에도
            그리드 셀이 자유롭게 줄어들어 가로 스크롤 안 남. */}
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 mb-2">
          <div className="min-w-0">
            <Label htmlFor="startDate">시작일</Label>
            <Input
              id="startDate"
              name="startDate"
              type="date"
              required
              value={startDate}
              onChange={(e) => {
                const v = e.target.value;
                setStartDate(v);
                // 시작일이 종료일을 넘어가면 여행 길이만큼 종료일도 같이 — 통째로 미룰 때 두 번 안 고치게
                if (v && v > endDate) setEndDate(addDaysUtc(v, trip.dayCount - 1).toISOString().slice(0, 10));
              }}
            />
          </div>
          <div className="min-w-0">
            <Label htmlFor="endDate">종료일</Label>
            <Input
              id="endDate"
              name="endDate"
              type="date"
              required
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
        <DateRangePreview startDate={startDate} endDate={endDate} />
      </section>

      {askMode && trip.sample && (
        <section aria-label="정해 둔 일정을 어디로" className="flex flex-col gap-1.5">
          <Label>정해 둔 일정은</Label>
          <input type="hidden" name="dateMode" value={dateMode} />
          <div role="radiogroup" aria-label="정해 둔 일정을 어디로" className="flex flex-col gap-1.5">
            {(
              [
                ["keep", "날짜 그대로 두기", trip.sample.name + " — " + (dayMoves(old, next, "keep").dropped.includes(trip.sample.order) ? "그날이 없어져" : `${dayText(trip.startDate, trip.sample.order)} 그대로`)],
                ["shift", "Day 순서대로 옮기기", trip.sample.name + " — " + (trip.sample.order < nextDayCount ? `${dayText(trip.startDate, trip.sample.order)} → ${dayText(startDate, trip.sample.order)}` : "그날이 없어져")],
              ] as const
            ).map(([v, label, hint]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={dateMode === v}
                onClick={() => setModeChoice(v)}
                className={
                  "pressable text-left rounded-[var(--radius-md)] border px-3 py-2 " +
                  (dateMode === v ? "border-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_8%,transparent)]" : "border-[var(--color-line-2)]")
                }
              >
                <span className="block text-body-s font-semibold">{label}</span>
                <span className="block text-caption text-[var(--color-text-2)] tabular-nums">{hint}</span>
              </button>
            ))}
          </div>
          {trip.stayCheckout && <p className="text-caption text-[var(--color-text-3)]">예약에 적은 날짜는 안 바뀌어 — 예약도 바꿨으면 예약 탭에서 고쳐줘.</p>}
        </section>
      )}

      {dropped.length > 0 && (
        <div
          className="rounded-[var(--radius-md)] border px-4 py-3 flex gap-3"
          style={{
            background: "color-mix(in oklab, var(--color-warn) 10%, transparent)",
            borderColor: "color-mix(in oklab, var(--color-warn) 38%, transparent)",
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-5 h-5 shrink-0 mt-0.5"
            style={{ color: "var(--color-warn)" }}
            aria-hidden
          >
            <path
              d="M12 9v4m0 4h.01M4.93 19h14.14a2 2 0 0 0 1.73-3l-7.07-12a2 2 0 0 0-3.46 0l-7.07 12a2 2 0 0 0 1.73 3z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="flex-1 text-body-s">
            {/* 제목은 본문색 — 경고색 글자는 연한 배경 위에서 라이트 테마 대비 4.41 (아이콘이 경고색) */}
            <div className="font-semibold mb-1 text-[var(--color-text)]">
              없어지는 날이 {dropped.length}일 있어
            </div>
            {goneTitles.length > 0 && (
              <p className="mb-1.5 text-[var(--color-text-2)] leading-relaxed break-words">
                하루 이름도 같이 지워져: <b className="text-[var(--color-text)]">{goneTitles.join(", ")}</b>
              </p>
            )}
            {movingCount === 0 ? (
              <p className="text-[var(--color-text-2)] leading-relaxed">{goneText} — 넣어 둔 장소는 없어.</p>
            ) : (
              <>
                <p className="text-[var(--color-text-2)] leading-relaxed">
                  {goneText}의 일정 <b className="text-[var(--color-text)]">{movingCount}곳</b>은:
                </p>
                <input type="hidden" name="shrinkMode" value={shrinkMode} />
                <div role="radiogroup" aria-label="잘리는 일정 처리" className="mt-2 flex flex-col gap-1.5">
                  {(
                    [
                      ["unassigned", "날짜 미정으로 빼기", "장소는 안 지워져 — 다른 날에 없는 곳은 Plan 맨 위 '날짜 미정'에 모여"],
                      ["last", by > 0 ? "가장 가까운 날 끝으로 옮기기" : `마지막 날(Day ${nextDayCount}) 끝으로 옮기기`, "시간·메모 그대로, 저장 후 원하는 날로 드래그"],
                    ] as const
                  ).map(([v, label, hint]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={shrinkMode === v}
                      onClick={() => setShrinkChoice(v)}
                      className={
                        "pressable text-left rounded-[var(--radius-md)] border px-3 py-2 " +
                        (shrinkMode === v ? "border-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_8%,transparent)]" : "border-[var(--color-line-2)]")
                      }
                    >
                      <span className="block font-semibold text-[var(--color-text)]">{label}</span>
                      <span className="block text-micro text-[var(--color-text-2)]">{hint}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 체류를 늘렸는데 숙소 예약은 예전 체크아웃 그대로 — 한 달 살기 연장에서 잊기 쉬움 */}
      {trip.stayCheckout && endDate > trip.stayCheckout && endDate > trip.endDate && (
        <p role="status" className="-mt-2 text-caption text-[var(--color-text-2)] leading-relaxed">
          숙소 예약 체크아웃은 {Number(trip.stayCheckout.slice(5, 7))}.{Number(trip.stayCheckout.slice(8, 10))} 이야 — 숙소도 연장했으면 예약 탭에서 체크아웃을 고쳐줘.
        </p>
      )}

      <section>
        <TimezoneField compact name="timezone" value={timezone} onChange={setTimezone} />
      </section>

      <section>
        <Label>커버 컬러</Label>
        <CoverColorPicker name="coverColor" value={coverColor} onChange={setCoverColor} />
      </section>

      {state.error && (
        <p className="text-body-s text-[var(--color-danger)]">
          {state.error}
        </p>
      )}

      <div className="flex gap-2 pt-2">
        <Button
          type="button"
          variant="tonal"
          size="lg"
          onClick={() => router.back()}
        >
          취소
        </Button>
        <Button
          type="submit"
          size="lg"
          disabled={pending || deleting}
          className="flex-1"
        >
          {pending ? "저장 중…" : "저장"}
        </Button>
      </div>

      <div className="pt-8 mt-4 border-t border-[var(--color-line)] space-y-2">
        <Button
          type="button"
          variant="tonal"
          size="md"
          full
          onClick={onDuplicate}
          disabled={duplicating || deleting || pending}
        >
          {duplicating ? "복제 중…" : "이 여행 복제 (장소·일정·체크리스트)"}
        </Button>
        <Button
          type="button"
          variant="danger"
          size="md"
          full
          onClick={onDelete}
          disabled={deleting || pending}
        >
          {deleting
            ? "삭제 중…"
            : `여행 전체 삭제${
                trip.assignedDayItemCount > 0
                  ? ` — 일정에 넣은 ${trip.assignedDayItemCount}곳도 같이`
                  : ""
              }`}
        </Button>
      </div>
    </form>
  );
}
