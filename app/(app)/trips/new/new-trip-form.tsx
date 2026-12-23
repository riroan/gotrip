"use client";

import { safeAction } from "@/lib/safe-action";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { createTripAction, type TripCreateState } from "../actions";
import { Button, Input, Label, DateRangePreview, chipClass } from "@/components/ui";
import { cn } from "@/lib/utils";
import { guessNights, guessTimeZone, isValidTimeZone } from "@/lib/timezone";
import { formatDayMarker, timezoneCity } from "@/lib/trip-helpers";
import { TRIP_COLOR_PRESETS } from "@/lib/brand-colors";
import { CoverColorPicker, TimezoneField } from "../trip-form-fields";

const initial: TripCreateState = { error: null };




// "YYYY-MM-DD" + n일
function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const STEPS = ["제목", "기간", "색"] as const;

export function NewTripForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    (prev: TripCreateState, fd: FormData) => safeAction(prev, () => createTripAction(prev, fd)),
    initial,
  );
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timezone, setTimezone] = useState("Asia/Seoul");
  // 시간대를 직접 고르기 전까지는 제목으로 추측 ("오사카 한 달" → Asia/Tokyo)
  const [tzTouched, setTzTouched] = useState(false);
  const [coverColor, setCoverColor] = useState(TRIP_COLOR_PRESETS[0]);

  const datesValid = !!startDate && !!endDate && startDate <= endDate;
  const canProceed =
    step === 0 ? title.trim().length > 0 : step === 1 ? datesValid && isValidTimeZone(timezone) : true;

  // 빈 채로 '다음'을 누르면 왜 안 넘어가는지 한 줄 (예전엔 버튼이 꺼져 있기만 해서 아무 반응이 없었음)
  const [nudge, setNudge] = useState(false);
  const goNext = () => {
    if (!canProceed) {
      setNudge(true);
      if (step === 0) document.getElementById("title")?.focus();
      return;
    }
    setNudge(false);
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
    <form
      action={formAction}
      // 마지막 단계 전엔 제출 막기 (입력 칸에서 Enter 를 눌러도 단계를 건너뛰지 않게 — 대신 다음 단계로)
      onSubmit={(e) => {
        if (step < 2) {
          e.preventDefault();
          goNext();
        }
      }}
      className="flex flex-col gap-6"
    >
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
          <span className="font-mono text-micro tracking-wider uppercase font-bold text-[var(--color-text-3)]">
            STEP {step + 1} / {STEPS.length}
          </span>
          <span className="font-mono text-micro tracking-wider uppercase text-[var(--color-text-4)]">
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
          <h2 className="text-display font-bold tracking-tight leading-tight">
            어디로 가?
          </h2>
          <p className="text-body-s text-[var(--color-text-3)] mt-2">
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
          onChange={(e) => {
            setTitle(e.target.value);
            if (!tzTouched) setTimezone(guessTimeZone(e.target.value) ?? "Asia/Seoul");
          }}
          autoFocus={step === 0}
          // 휴대폰 키보드의 '다음' — 이 단계엔 제출 버튼이 없어 Enter 가 아무 일도 안 했음
          enterKeyHint="next"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              goNext();
            }
          }}
        />
      </section>

      {/* Step 1 — 기간 + 시간대 */}
      <section
        className={cn("flex flex-col gap-3", step !== 1 && "hidden")}
        aria-hidden={step !== 1}
      >
        <div>
          <h2 className="text-display font-bold tracking-tight leading-tight">
            언제?
          </h2>
          <p className="text-body-s text-[var(--color-text-3)] mt-2">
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
                if (!v) return;
                // 기간은 그대로 두고 옮김. 처음이면 이름에 적은 기간("한 달 살기" → 30일)으로
                const nights = datesValid ? Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000) : (guessNights(title) ?? 0);
                const from = Date.parse(v);
                if (Number.isNaN(from)) return;
                setEndDate(addDaysIso(v, nights));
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
            {[1, 2, 3, 4, 6, 13, 29].map((nights) => {
              const end = addDaysIso(startDate, nights);
              const active = endDate === end;
              return (
                <button
                  key={nights}
                  type="button"
                  onClick={() => setEndDate(end)}
                  aria-pressed={active}
                  className={chipClass(active)}
                >
                  {/* 긴 체류(한 달 살기)는 '2주'·'한 달'로 */}
                  {nights === 13 ? "2주" : nights === 29 ? "한 달 (30일)" : `${nights}박 ${nights + 1}일`}
                </button>
              );
            })}
          </div>
        )}
        <DateRangePreview startDate={startDate} endDate={endDate} />
        <div className="mt-2">
          {/* 이름에서 알아낸 나라면 한 줄만 — 칩 열두 개가 화면 절반을 차지했음 */}
          {!tzTouched && guessTimeZone(title) === timezone ? (
            <p className="flex items-center gap-2 text-body-s text-[var(--color-text-2)]">
              <span className="flex-1 min-w-0">{timezoneCity(timezone)} 시간으로 맞췄어</span>
              <button type="button" onClick={() => setTzTouched(true)} className="pressable tap-target shrink-0 px-1 text-caption font-semibold text-[var(--color-cyan)]">
                바꾸기
              </button>
            </p>
          ) : (
            <TimezoneField
              value={timezone}
              onChange={(tz) => {
                setTzTouched(true);
                setTimezone(tz);
              }}
            />
          )}
        </div>
      </section>

      {/* Step 2 — 색 + 요약 */}
      <section
        className={cn("flex flex-col gap-3", step !== 2 && "hidden")}
        aria-hidden={step !== 2}
      >
        <div>
          <h2 className="text-display font-bold tracking-tight leading-tight">
            색을 골라.
          </h2>
          <p className="text-body-s text-[var(--color-text-3)] mt-2">
            여행 카드 좌측 인디케이터에 쓰여.
          </p>
        </div>
        <CoverColorPicker name="coverColorRadio" value={coverColor} onChange={setCoverColor} />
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
          className="text-body-s text-[var(--color-danger)]"
        >
          {state.error}
        </p>
      )}

      {nudge && !canProceed && (
        <p role="alert" className="text-body-s text-[var(--color-danger)]">
          {step === 0 ? "여행 이름을 먼저 적어줘." : "시작일과 종료일을 골라줘 (종료일은 시작일 이후)."}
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
            // key 를 달리해 '다음'과 '여행 만들기'를 서로 다른 버튼으로 — 같은 버튼의 type 이 button→submit 으로
            // 바뀌면 '다음'을 누른 그 클릭이 제출로 이어져 마지막 단계를 건너뛰고 여행이 바로 만들어졌음
            key="next"
            type="button"
            size="lg"
            full
            onClick={goNext}
            className={cn("flex-1", !canProceed && "opacity-50")}
          >
            다음
          </Button>
        ) : (
          <Button
            key="submit"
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
        <div className="text-title font-bold tracking-tight truncate">
          {title.trim() || "(이름 없음)"}
        </div>
        <div className="mt-1.5 text-caption text-[var(--color-text-3)] font-mono">
          {fmtDate(startDate)} → {fmtDate(endDate)}
        </div>
      </div>
    </div>
  );
}
