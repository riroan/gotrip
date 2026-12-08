"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { isValidTimeZone, TZ_CITY_CHIPS } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import {
  updateTripAction,
  deleteTripByIdAction,
  duplicateTripAction,
  type TripUpdateState,
} from "../../actions";
import { dayCountInclusive } from "@/lib/schemas/trip";
import { Button, Input, Label, DateRangePreview, useConfirm } from "@/components/ui";
import { TRIP_COLOR_PRESETS } from "@/lib/brand-colors";

const TZ_PRESETS = [
  "Asia/Seoul",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Asia/Taipei",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Ho_Chi_Minh",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Rome",
  "America/Los_Angeles",
  "America/New_York",
  "America/Vancouver",
  "Australia/Sydney",
  "Pacific/Auckland",
  "UTC",
];

const COLOR_PRESETS = TRIP_COLOR_PRESETS;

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
  };
};

export function EditTripForm({ trip }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const [state, formAction, pending] = useActionState(updateTripAction, initial);
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate);
  const [timezone, setTimezone] = useState(trip.timezone);
  const [deleting, setDeleting] = useState(false);

  const nextDayCount =
    startDate && endDate && startDate <= endDate
      ? dayCountInclusive(startDate, endDate)
      : 0;
  const shrinking = nextDayCount > 0 && nextDayCount < trip.dayCount;
  const daysToBeRemoved = shrinking ? trip.dayCount - nextDayCount : 0;

  // 복제 → 새 여행 편집 화면으로 이동 (날짜부터 고치게). 서버 액션의 redirect 는 throw 로 전파.
  const [duplicating, setDuplicating] = useState(false);
  async function onDuplicate() {
    setDuplicating(true);
    try {
      await duplicateTripAction(trip.id);
    } catch {
      setDuplicating(false);
    }
  }

  async function onDelete() {
    const ok = await confirm({
      title: `"${trip.title}" 여행을 삭제할까?`,
      description:
        trip.assignedDayItemCount > 0
          ? `Day·DayItem·Place 전부 사라져. 배치된 장소 ${trip.assignedDayItemCount}개 포함. 되돌릴 수 없음.`
          : "Day·Place 전부 사라져. 되돌릴 수 없음.",
      confirmLabel: "삭제",
      tone: "danger",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteTripByIdAction(trip.id);
    } catch {
      setDeleting(false);
    }
  }

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="id" value={trip.id} />

      <section>
        <Label htmlFor="title">제목</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={100}
          defaultValue={trip.title}
        />
      </section>

      <section>
        {/* 2열 유지. min-w-0 덕분에 type=date 네이티브 picker 의 intrinsic min-width 에도
            그리드 셀이 자유롭게 줄어들어 가로 스크롤 안 남. */}
        <div className="grid grid-cols-2 gap-3 mb-2">
          <div className="min-w-0">
            <Label htmlFor="startDate">시작일</Label>
            <Input
              id="startDate"
              name="startDate"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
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

      {shrinking && (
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
          <div className="flex-1 text-[var(--text-body-s)]">
            <div
              className="font-semibold mb-1"
              style={{ color: "var(--color-warn)" }}
            >
              기간이 {daysToBeRemoved}일 짧아짐
            </div>
            <p className="text-[var(--color-text-2)] leading-relaxed">
              없어지는 Day 의 일정은{" "}
              <b className="text-[var(--color-text)]">마지막 날(Day {nextDayCount}) 끝으로 옮겨짐</b>.
              저장 후 원하는 날로 다시 드래그해.
            </p>
          </div>
        </div>
      )}

      <section>
        <Label htmlFor="timezone">현지 시간대</Label>
        <div className="flex flex-wrap gap-1.5 mb-2" aria-label="여행지 시간대 빠른 선택">
          {TZ_CITY_CHIPS.map(([label, tz]) => (
            <button
              key={label}
              type="button"
              onClick={() => setTimezone(tz)}
              aria-pressed={timezone === tz}
              className={cn(
                "pressable tap-target px-2.5 h-8 rounded-[var(--radius-pill)] text-[var(--text-caption)] border",
                timezone === tz
                  ? "border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_14%,transparent)]"
                  : "border-[var(--color-line-2)] text-[var(--color-text-3)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Input
          id="timezone"
          name="timezone"
          list="tz-presets-edit"
          required
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
        />
        {!isValidTimeZone(timezone) && (
          <p className="text-[var(--text-micro)] text-[var(--color-danger)] mt-1.5">
            알 수 없는 시간대야 — 목록에서 골라줘 (예: Asia/Tokyo)
          </p>
        )}
        <datalist id="tz-presets-edit">
          {TZ_PRESETS.map((tz) => (
            <option key={tz} value={tz} />
          ))}
        </datalist>
      </section>

      <section>
        <Label>커버 컬러</Label>
        <CoverColorPicker defaultValue={trip.coverColor ?? COLOR_PRESETS[0]} />
      </section>

      {state.error && (
        <p className="text-[var(--text-body-s)] text-[var(--color-danger)]">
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
                  ? ` — ${trip.assignedDayItemCount}개 배치 항목 포함`
                  : ""
              }`}
        </Button>
      </div>
    </form>
  );
}

function CoverColorPicker({ defaultValue }: { defaultValue: string }) {
  const inPresets = COLOR_PRESETS.includes(defaultValue);
  return (
    <div className="flex gap-2 items-center flex-wrap">
      {COLOR_PRESETS.map((c, i) => (
        <label
          key={c}
          className="pressable cursor-pointer block w-9 h-9 rounded-[var(--radius-md)]
                     ring-offset-2 ring-offset-[var(--color-app)]
                     has-[input:checked]:ring-2 has-[input:checked]:ring-[var(--color-cyan)]"
          style={{ background: c }}
          title={c}
        >
          <input
            type="radio"
            name="coverColor"
            value={c}
            defaultChecked={inPresets ? c === defaultValue : i === 0}
            className="sr-only"
          />
        </label>
      ))}
    </div>
  );
}
