"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { updateTripAction, deleteTripByIdAction, type TripUpdateState } from "../../actions";
import { dayCountInclusive } from "@/lib/schemas/trip";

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

const FIELD =
  "w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-base text-white focus:outline-none focus:border-[color:var(--color-accent-cyan)]";
const LABEL =
  "block text-xs tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5";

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
  const [state, formAction, pending] = useActionState(updateTripAction, initial);
  const [title, setTitle] = useState(trip.title);
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate);
  const [timezone, setTimezone] = useState(trip.timezone);
  const [coverColor, setCoverColor] = useState(trip.coverColor ?? "#5EEBDB");
  const [deleting, setDeleting] = useState(false);

  const nextDayCount =
    startDate && endDate && startDate <= endDate
      ? dayCountInclusive(startDate, endDate)
      : 0;
  const shrinking = nextDayCount > 0 && nextDayCount < trip.dayCount;
  const daysToBeRemoved = shrinking ? trip.dayCount - nextDayCount : 0;

  async function onDelete() {
    if (!confirm(`"${trip.title}" 여행 전체를 삭제할까? Day·DayItem·Place 모두 사라지고 되돌릴 수 없음.`)) return;
    setDeleting(true);
    try {
      await deleteTripByIdAction(trip.id);
    } catch {
      setDeleting(false);
    }
  }

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="id" value={trip.id} />

      <div>
        <label htmlFor="title" className={LABEL}>제목</label>
        <input
          id="title"
          name="title"
          required
          maxLength={100}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={FIELD}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="startDate" className={LABEL}>시작일</label>
          <input
            id="startDate"
            name="startDate"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor="endDate" className={LABEL}>종료일</label>
          <input
            id="endDate"
            name="endDate"
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={FIELD}
          />
        </div>
      </div>

      {shrinking && (
        <div className="rounded-lg border border-[color:var(--color-accent-amber)]/40 bg-[color:var(--color-accent-amber)]/10 p-3 text-sm">
          <div className="font-semibold text-[color:var(--color-accent-amber)] mb-1">
            ⚠ 기간이 {daysToBeRemoved}일 짧아짐
          </div>
          <p className="text-[color:var(--color-fg-muted)] text-[13px] leading-relaxed">
            삭제되는 Day에 배치돼 있던 장소들은{" "}
            <b className="text-[color:var(--color-fg)]">후보지 풀로 자동 복귀</b>함.
            Place 자체는 삭제되지 않아.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="timezone" className={LABEL}>현지 시간대</label>
        <input
          id="timezone"
          name="timezone"
          list="tz-presets"
          required
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          className={FIELD}
        />
        <datalist id="tz-presets">
          {TZ_PRESETS.map((tz) => <option key={tz} value={tz} />)}
        </datalist>
      </div>

      <div>
        <label htmlFor="coverColor" className={LABEL}>커버 컬러</label>
        <input
          id="coverColor"
          name="coverColor"
          type="color"
          value={coverColor}
          onChange={(e) => setCoverColor(e.target.value)}
          className="w-16 h-10 rounded-md bg-transparent border border-[color:var(--color-border)] cursor-pointer"
        />
      </div>

      {state.error && (
        <p className="text-sm text-[color:var(--color-cat-food)]">{state.error}</p>
      )}

      <div className="flex gap-2 pt-4">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 py-2.5 rounded-lg border border-[color:var(--color-border)] text-[color:var(--color-fg-muted)]"
        >
          취소
        </button>
        <button
          type="submit"
          disabled={pending || deleting}
          className="flex-1 rounded-lg bg-[color:var(--color-accent-cyan)] text-[color:var(--color-bg)] font-semibold py-2.5 disabled:opacity-60"
        >
          {pending ? "저장 중…" : "저장"}
        </button>
      </div>

      <div className="pt-8 border-t border-[color:var(--color-border)]">
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting || pending}
          className="w-full text-sm text-[color:var(--color-cat-food)] opacity-80 hover:opacity-100 disabled:opacity-40"
        >
          {deleting ? "삭제 중…" : `여행 전체 삭제 (${trip.assignedDayItemCount}개 배치 항목 포함)`}
        </button>
      </div>
    </form>
  );
}
