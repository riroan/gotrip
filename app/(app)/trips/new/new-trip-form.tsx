"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { createTripAction, type TripCreateState } from "../actions";
import { Button, Input, Label, DateRangePreview } from "@/components/ui";

const initial: TripCreateState = { error: null };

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

const COLOR_PRESETS = [
  "#5EEBDB",
  "#A78BFA",
  "#F5B041",
  "#FF7A99",
  "#6DD39B",
  "#7BA9D4",
];

export function NewTripForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(createTripAction, initial);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  return (
    <form action={formAction} className="space-y-6">
      <section>
        <Label htmlFor="title">제목</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={100}
          placeholder="예: 교토 3박 4일"
          autoFocus
        />
      </section>

      <section>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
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
                // 종료일이 비었거나 시작보다 빠르면 자동으로 같은 날로
                if (v && (!endDate || endDate < v)) setEndDate(v);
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
              min={startDate || undefined}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
        <DateRangePreview startDate={startDate} endDate={endDate} />
      </section>

      <section>
        <Label htmlFor="timezone">현지 시간대</Label>
        <Input
          id="timezone"
          name="timezone"
          list="tz-presets"
          defaultValue="Asia/Seoul"
          required
        />
        <datalist id="tz-presets">
          {TZ_PRESETS.map((tz) => (
            <option key={tz} value={tz} />
          ))}
        </datalist>
        <p className="text-[var(--text-micro)] text-[var(--color-text-3)] mt-1.5">
          여행지 기준 — Day별 시간 표시에 사용
        </p>
      </section>

      <section>
        <Label optional>커버 컬러</Label>
        <CoverColorPicker />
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
          disabled={pending}
          className="flex-1"
        >
          {pending ? "만드는 중…" : "여행 만들기"}
        </Button>
      </div>
    </form>
  );
}

function CoverColorPicker() {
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
            defaultChecked={i === 0}
            className="sr-only"
          />
        </label>
      ))}
    </div>
  );
}
