"use client";

import { useActionState } from "react";
import { createTripAction, type TripCreateState } from "../actions";

const initial: TripCreateState = { error: null };

// 한국 + 주요 해외 여행지 TZ. 확장 필요하면 datalist 대신 Combobox 로 교체.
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

export function NewTripForm() {
  const [state, formAction, pending] = useActionState(createTripAction, initial);

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label htmlFor="title" className={LABEL}>
          제목
        </label>
        <input
          id="title"
          name="title"
          required
          maxLength={100}
          placeholder="예: 교토 3박 4일"
          className={FIELD}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="startDate" className={LABEL}>
            시작일
          </label>
          <input
            id="startDate"
            name="startDate"
            type="date"
            required
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor="endDate" className={LABEL}>
            종료일
          </label>
          <input
            id="endDate"
            name="endDate"
            type="date"
            required
            className={FIELD}
          />
        </div>
      </div>

      <div>
        <label htmlFor="timezone" className={LABEL}>
          현지 시간대
        </label>
        <input
          id="timezone"
          name="timezone"
          list="tz-presets"
          defaultValue="Asia/Seoul"
          required
          className={FIELD}
        />
        <datalist id="tz-presets">
          {TZ_PRESETS.map((tz) => (
            <option key={tz} value={tz} />
          ))}
        </datalist>
        <p className="text-[11px] text-[color:var(--color-fg-muted)] mt-1.5">
          여행지 기준. 해외 여행 시 현지 시간대를 골라야 Day별 시간 표시가 맞아.
        </p>
      </div>

      <div>
        <label htmlFor="coverColor" className={LABEL}>
          커버 컬러 (선택)
        </label>
        <input
          id="coverColor"
          name="coverColor"
          type="color"
          defaultValue="#5EEBDB"
          className="w-16 h-10 rounded-md bg-transparent border border-[color:var(--color-border)] cursor-pointer"
        />
      </div>

      {state.error && (
        <p className="text-sm text-[color:var(--color-cat-food)]">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-[color:var(--color-accent-cyan)] text-[color:var(--color-bg)] font-semibold py-3 disabled:opacity-60 disabled:cursor-not-allowed transition"
      >
        {pending ? "만드는 중…" : "여행 만들기"}
      </button>
    </form>
  );
}
