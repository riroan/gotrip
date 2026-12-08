"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { createTripAction, type TripCreateState } from "../actions";
import { Button, Input, Label, DateRangePreview } from "@/components/ui";
import { cn } from "@/lib/utils";
import { isValidTimeZone } from "@/lib/timezone";
import { formatDayMarker } from "@/lib/trip-helpers";
import { TRIP_COLOR_PRESETS } from "@/lib/brand-colors";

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

const COLOR_PRESETS = TRIP_COLOR_PRESETS;

// 자주 가는 여행지 → 시간대 (같은 시간대 도시는 묶음 라벨)
const TZ_CITY_CHIPS: ReadonlyArray<[string, string]> = [
  ["한국", "Asia/Seoul"],
  ["일본", "Asia/Tokyo"],
  ["대만", "Asia/Taipei"],
  ["중국", "Asia/Shanghai"],
  ["베트남", "Asia/Ho_Chi_Minh"],
  ["태국", "Asia/Bangkok"],
  ["싱가포르", "Asia/Singapore"],
  ["런던", "Europe/London"],
  ["파리·로마·베를린", "Europe/Paris"],
  ["뉴욕", "America/New_York"],
  ["LA", "America/Los_Angeles"],
  ["시드니", "Australia/Sydney"],
];

// "YYYY-MM-DD" + n일
function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const STEPS = ["제목", "기간", "색"] as const;

export function NewTripForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(createTripAction, initial);
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timezone, setTimezone] = useState("Asia/Seoul");
  const [coverColor, setCoverColor] = useState(COLOR_PRESETS[0]);

  const datesValid = !!startDate && !!endDate && startDate <= endDate;
  const canProceed =
    step === 0 ? title.trim().length > 0 : step === 1 ? datesValid && isValidTimeZone(timezone) : true;

  const goNext = () => {
    if (!canProceed) return;
    setStep((s) => Math.min(2, s + 1));
  };
  const goPrev = () => {
    if (step === 0) {
      router.back();
      return;
    }
    setStep((s) => Math.max(0, s - 1));
  };

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {/* 진행 표시 — 3-segment progress bar + STEP n / 3 mono eyebrow */}
      <div className="flex flex-col gap-2">
        <div className="flex gap-1 h-[3px]" aria-hidden>
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={cn(
                "flex-1 rounded-[2px] transition-colors",
                i <= step
                  ? "bg-[var(--color-cyan)]"
                  : "bg-[var(--color-line)]",
              )}
              style={{
                transitionDuration: "var(--duration-standard)",
              }}
            />
          ))}
        </div>
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-[var(--text-micro)] tracking-wider uppercase font-bold text-[var(--color-text-3)]">
            STEP {step + 1} / {STEPS.length}
          </span>
          <span className="font-mono text-[var(--text-micro)] tracking-wider uppercase text-[var(--color-text-4)]">
            {STEPS[step]}
          </span>
        </div>
      </div>

      {/* 항상 마운트되는 hidden 필드들 — FormData 직렬화에 필요 */}
      <input type="hidden" name="timezone" value={timezone} />
      <input type="hidden" name="coverColor" value={coverColor} />

      {/* Step 0 — 제목 */}
      <section
        className={cn("flex flex-col gap-3", step !== 0 && "hidden")}
        aria-hidden={step !== 0}
      >
        <div>
          <h2 className="text-[var(--text-display)] font-bold tracking-tight leading-tight">
            어디로 가?
          </h2>
          <p className="text-[var(--text-body-s)] text-[var(--color-text-3)] mt-2">
            여행 이름은 나중에 바꿀 수 있어.
          </p>
        </div>
        <Label htmlFor="title">제목</Label>
        <Input
          id="title"
          name="title"
          required={step === 0}
          maxLength={100}
          placeholder="예) 교토 3박 4일"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus={step === 0}
        />
      </section>

      {/* Step 1 — 기간 + 시간대 */}
      <section
        className={cn("flex flex-col gap-3", step !== 1 && "hidden")}
        aria-hidden={step !== 1}
      >
        <div>
          <h2 className="text-[var(--text-display)] font-bold tracking-tight leading-tight">
            언제?
          </h2>
          <p className="text-[var(--text-body-s)] text-[var(--color-text-3)] mt-2">
            시작일과 종료일을 골라.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="min-w-0">
            <Label htmlFor="startDate">시작</Label>
            <Input
              id="startDate"
              name="startDate"
              type="date"
              required={step === 1}
              value={startDate}
              onChange={(e) => {
                const v = e.target.value;
                setStartDate(v);
                if (v && (!endDate || endDate < v)) setEndDate(v);
              }}
            />
          </div>
          <div className="min-w-0">
            <Label htmlFor="endDate">종료</Label>
            <Input
              id="endDate"
              name="endDate"
              type="date"
              required={step === 1}
              min={startDate || undefined}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
        {/* 시작일만 고르면 자주 쓰는 기간으로 종료일 한 번에 */}
        {startDate && (
          <div className="flex flex-wrap gap-1.5" aria-label="기간 빠른 선택">
            {[1, 2, 3, 4, 6].map((nights) => {
              const end = addDaysIso(startDate, nights);
              const active = endDate === end;
              return (
                <button
                  key={nights}
                  type="button"
                  onClick={() => setEndDate(end)}
                  aria-pressed={active}
                  className={cn(
                    "pressable tap-target px-2.5 h-8 rounded-[var(--radius-pill)] text-[var(--text-caption)] border",
                    active
                      ? "border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_14%,transparent)]"
                      : "border-[var(--color-line-2)] text-[var(--color-text-3)]",
                  )}
                >
                  {nights}박 {nights + 1}일
                </button>
              );
            })}
          </div>
        )}
        <DateRangePreview startDate={startDate} endDate={endDate} />
        <div className="mt-2">
          <Label htmlFor="timezone">현지 시간대</Label>
          {/* 도시 이름으로 고르기 — "Asia/Tokyo" 같은 표기를 몰라도 되게 */}
          <div className="flex flex-wrap gap-1.5 mb-2" aria-label="여행지 시간대 빠른 선택">
            {TZ_CITY_CHIPS.map(([label, tz]) => {
              const active = timezone === tz;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setTimezone(tz)}
                  aria-pressed={active}
                  className={cn(
                    "pressable tap-target px-2.5 h-8 rounded-[var(--radius-pill)] text-[var(--text-caption)] border",
                    active
                      ? "border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_14%,transparent)]"
                      : "border-[var(--color-line-2)] text-[var(--color-text-3)]",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <Input
            id="timezone"
            list="tz-presets"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          />
          <datalist id="tz-presets">
            {TZ_PRESETS.map((tz) => (
              <option key={tz} value={tz} />
            ))}
          </datalist>
          {isValidTimeZone(timezone) ? (
            <p className="text-[var(--text-micro)] text-[var(--color-text-3)] mt-1.5">
              여행지 기준 — Day별 시간 표시에 사용
            </p>
          ) : (
            <p className="text-[var(--text-micro)] text-[var(--color-danger)] mt-1.5">
              알 수 없는 시간대야 — 목록에서 골라줘 (예: Asia/Tokyo)
            </p>
          )}
        </div>
      </section>

      {/* Step 2 — 색 + 요약 */}
      <section
        className={cn("flex flex-col gap-3", step !== 2 && "hidden")}
        aria-hidden={step !== 2}
      >
        <div>
          <h2 className="text-[var(--text-display)] font-bold tracking-tight leading-tight">
            색을 골라.
          </h2>
          <p className="text-[var(--text-body-s)] text-[var(--color-text-3)] mt-2">
            여행 카드 좌측 인디케이터에 쓰여.
          </p>
        </div>
        <CoverColorPicker value={coverColor} onChange={setCoverColor} />
        <SummaryCard
          title={title}
          startDate={startDate}
          endDate={endDate}
          color={coverColor}
        />
      </section>

      {state.error && (
        <p
          role="alert"
          className="text-[var(--text-body-s)] text-[var(--color-danger)]"
        >
          {state.error}
        </p>
      )}

      <div className="flex gap-2 pt-2">
        <Button
          type="button"
          variant="tonal"
          size="lg"
          onClick={goPrev}
        >
          {step === 0 ? "취소" : "이전"}
        </Button>
        {step < 2 ? (
          <Button
            type="button"
            size="lg"
            full
            disabled={!canProceed}
            onClick={goNext}
            className="flex-1"
          >
            다음
          </Button>
        ) : (
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="flex-1"
          >
            {pending ? "만드는 중…" : "여행 만들기"}
          </Button>
        )}
      </div>
    </form>
  );
}

function CoverColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="flex gap-2 items-center flex-wrap">
      {COLOR_PRESETS.map((c) => (
        <label
          key={c}
          className={cn(
            "pressable cursor-pointer block w-10 h-10 rounded-[var(--radius-md)]",
            "ring-offset-2 ring-offset-[var(--color-app)]",
            "has-[input:checked]:ring-2 has-[input:checked]:ring-[var(--color-cyan)]",
          )}
          style={{ background: c }}
          title={c}
        >
          <input
            type="radio"
            name="coverColorRadio"
            value={c}
            checked={value === c}
            onChange={() => onChange(c)}
            className="sr-only"
          />
        </label>
      ))}
    </div>
  );
}

// `iso` 가 빈 문자열일 수 있어 (입력 전) 별도 분기. T00:00:00Z 부착으로
// "YYYY-MM-DD" date-only 도 UTC 자정으로 강제 → formatDayMarker 와 동일 의미.
function fmtDate(iso: string) {
  if (!iso) return "—";
  return formatDayMarker(iso + "T00:00:00Z");
}

function SummaryCard({
  title,
  startDate,
  endDate,
  color,
}: {
  title: string;
  startDate: string;
  endDate: string;
  color: string;
}) {
  return (
    <div
      className="mt-4 flex gap-3.5 p-4 rounded-[var(--radius-lg)]
                 bg-[var(--color-surface)] border border-[var(--color-line)]"
    >
      <span
        aria-hidden
        className="w-1 self-stretch rounded-full shrink-0"
        style={{ background: color }}
      />
      <div className="flex-1 min-w-0">
        <div className="text-[var(--text-title)] font-bold tracking-tight truncate">
          {title.trim() || "(이름 없음)"}
        </div>
        <div className="mt-1.5 text-[var(--text-caption)] text-[var(--color-text-3)] font-mono">
          {fmtDate(startDate)} → {fmtDate(endDate)}
        </div>
      </div>
    </div>
  );
}
