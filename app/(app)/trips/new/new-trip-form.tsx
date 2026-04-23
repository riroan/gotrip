"use client";

import { useActionState } from "react";
import { createTripAction, type TripCreateState } from "../actions";
import { Button, Input, Label } from "@/components/ui";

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

// 자주 쓰는 커버 컬러 프리셋. Remix v1 팔레트 + 파생.
const COLOR_PRESETS = [
  "#5EEBDB",
  "#A78BFA",
  "#F5B041",
  "#FF7A99",
  "#6DD39B",
  "#7BA9D4",
];

export function NewTripForm() {
  const [state, formAction, pending] = useActionState(createTripAction, initial);

  return (
    <form action={formAction} className="space-y-6">
      {/* Section: 제목 */}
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

      {/* Section: 기간 */}
      <section className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="startDate">시작일</Label>
          <Input id="startDate" name="startDate" type="date" required />
        </div>
        <div>
          <Label htmlFor="endDate">종료일</Label>
          <Input id="endDate" name="endDate" type="date" required />
        </div>
      </section>

      {/* Section: 현지 TZ */}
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

      {/* Section: 커버 컬러 */}
      <section>
        <Label optional>커버 컬러</Label>
        <CoverColorPicker defaultValue={COLOR_PRESETS[0]} />
      </section>

      {state.error && (
        <p className="text-[var(--text-body-s)] text-[var(--color-danger)]">
          {state.error}
        </p>
      )}

      <Button type="submit" size="lg" full disabled={pending}>
        {pending ? "만드는 중…" : "여행 만들기"}
      </Button>
    </form>
  );
}

function CoverColorPicker({ defaultValue }: { defaultValue: string }) {
  // name="coverColor" 숨겨진 input 을 radio 로 동기화.
  return (
    <div className="flex gap-2 items-center flex-wrap">
      {[
        "#5EEBDB",
        "#A78BFA",
        "#F5B041",
        "#FF7A99",
        "#6DD39B",
        "#7BA9D4",
      ].map((c, i) => (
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
