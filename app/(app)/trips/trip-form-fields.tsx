"use client";

// 새 여행·여행 편집 폼이 같이 쓰는 입력: 현지 시간대, 커버 색.
import { useId, useState } from "react";
import { Input, Label, chipClass } from "@/components/ui";
import { isValidTimeZone, TZ_CITY_CHIPS } from "@/lib/timezone";
import { TRIP_COLOR_PRESETS } from "@/lib/brand-colors";
import { timezoneCity } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";

// 직접 입력할 때 datalist 제안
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

export function TimezoneField({
  value,
  onChange,
  name,
  compact = false,
}: {
  /** 이미 맞춰진 시간대면 한 줄만 — 칩 열두 개가 화면 절반을 차지했음 */
  compact?: boolean;
  value: string;
  onChange: (tz: string) => void;
  name?: string; // 폼 전송 시 필드명 (없으면 상위가 hidden input 등으로 전송)
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  if (compact && !open && isValidTimeZone(value))
    return (
      <p className="flex items-center gap-2 text-body-s text-[var(--color-text-2)]">
        {name && <input type="hidden" name={name} value={value} />}
        <span className="flex-1 min-w-0">현지 시간대 · {timezoneCity(value)}</span>
        <button type="button" onClick={() => setOpen(true)} className="pressable tap-target tap-text shrink-0 px-1 text-caption font-semibold text-[var(--color-cyan)]">
          바꾸기
        </button>
      </p>
    );
  return (
    <div>
      <Label htmlFor="timezone">현지 시간대</Label>
      {/* 도시 이름으로 고르기 — "Asia/Tokyo" 같은 표기를 몰라도 되게 */}
      <div className="flex flex-wrap gap-1.5 mb-2" aria-label="여행지 시간대 빠른 선택">
        {TZ_CITY_CHIPS.map(([label, tz]) => (
          <button
            key={label}
            type="button"
            onClick={() => onChange(tz)}
            aria-pressed={value === tz}
            className={chipClass(value === tz)}
          >
            {label}
          </button>
        ))}
      </div>
      <Input
        id="timezone"
        name={name}
        required={!!name}
        list={listId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={listId}>
        {TZ_PRESETS.map((tz) => (
          <option key={tz} value={tz} />
        ))}
      </datalist>
      {isValidTimeZone(value) ? (
        <p className="text-micro text-[var(--color-text-3)] mt-1.5">여행지 기준 — Day별 시간 표시에 사용</p>
      ) : (
        <p className="text-micro text-[var(--color-danger)] mt-1.5">
          알 수 없는 시간대야 — 목록에서 골라줘 (예: Asia/Tokyo)
        </p>
      )}
    </div>
  );
}

// 커버 색 — 제어(value/onChange) 또는 비제어(defaultValue, 폼 전송은 radio name 으로) 둘 다.
export function CoverColorPicker({
  name,
  value,
  onChange,
  defaultValue,
}: {
  name: string;
  value?: string;
  onChange?: (c: string) => void;
  defaultValue?: string | null;
}) {
  const controlled = value !== undefined;
  const initial = defaultValue && TRIP_COLOR_PRESETS.includes(defaultValue) ? defaultValue : TRIP_COLOR_PRESETS[0];
  return (
    <div className="flex gap-2 items-center flex-wrap">
      {TRIP_COLOR_PRESETS.map((c) => (
        <label
          key={c}
          className={cn(
            "pressable relative cursor-pointer block w-10 h-10 rounded-[var(--radius-md)]",
            "ring-offset-2 ring-offset-[var(--color-app)]",
            "has-[input:checked]:ring-2 has-[input:checked]:ring-[var(--color-cyan)]",
          )}
          style={{ background: c }}
          title={c}
        >
          <input
            type="radio"
            name={name}
            value={c}
            {...(controlled ? { checked: value === c, onChange: () => onChange?.(c) } : { defaultChecked: c === initial })}
            className="sr-only"
          />
        </label>
      ))}
    </div>
  );
}
