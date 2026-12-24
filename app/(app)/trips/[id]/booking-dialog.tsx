"use client";

import { enterToNext } from "@/lib/enter-to-next";
import { dateFormat } from "@/lib/intl";
import { Check, ClipboardPaste, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { keepBookingDraft, readBookingDraft } from "@/lib/booking-draft";
import { parseBookings, type ParsedBooking } from "@/lib/booking-parse";
import { useToast } from "@/lib/toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateBooking,
  useUpdateBooking,
  useDeleteBooking,
  type BookingKind,
  type TripDetail,
  settleUnlessOffline,
  isBusy,
  tripKey,
} from "@/lib/hooks/use-trip-data";
import {
  Button,
  chipClass,
  Input,
  Textarea,
  Label,
  useConfirm,
  DraggableSheet,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { bookingIsoToInput, reservedFor, tripHour, unplannedBooking, wallClockToIso } from "@/lib/booking-time";
import { placeLabel, shortAddress } from "@/lib/place-label";
import { addDaysUtc } from "@/lib/day-count";
import { todayDayIndex } from "@/lib/trip-helpers";
import { useAddToDay, useMoveItem } from "./today-cards";
import { HotelIcon, PlaneIcon, ReserveIcon, TrainIcon } from "./booking-icons";

type Booking = TripDetail["bookings"][number];

// gap: 숙소 없는 밤 구간에서 열면 숙소·체크인/아웃을 미리 채움
type Mode =
  // preset: Today '예약했어?' 에서 — 식당·체험 예약을 장소 이름·그날 날짜로 미리 채움
  | { kind: "create"; gap?: { from: string; to: string }; preset?: { title: string; date?: string; time?: string; location?: string; kind?: BookingKind; notes?: string } }
  | { kind: "edit"; item: Booking };

const KIND_OPTIONS: ReadonlyArray<{
  key: BookingKind;
  label: string;
  Icon: typeof PlaneIcon;
}> = [
  { key: "flight", label: "항공편", Icon: PlaneIcon },
  { key: "stay", label: "숙소", Icon: HotelIcon },
  { key: "transport", label: "교통", Icon: TrainIcon },
  { key: "activity", label: "식당·체험", Icon: ReserveIcon },
];

// 기본 시작 = 여행 기간 중이면 오늘, 아니면 여행 첫날 — 12:00 (벽시계).
// 몇 달 뒤 여행의 예약을 넣을 때마다 날짜를 바꿔야 하던 불편.
function defaultStartLocal(trip?: { startDate: string; endDate: string; timezone: string }): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  let today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (trip) {
    try {
      today = dateFormat("en-CA", { timeZone: trip.timezone }).format(d);
    } catch {
      /* 기기 날짜 사용 */
    }
    const start = trip.startDate.slice(0, 10);
    const end = trip.endDate.slice(0, 10);
    if (today < start || today > end) return `${start}T12:00`;
    // 여행 중이면 다음 끼니 때로 — 저녁에 열어도 이미 지난 낮 12시가 떴음
    const hour = tripHour(trip.timezone, d);
    if (hour >= 18 && today < end) return `${addDaysUtc(today, 1).toISOString().slice(0, 10)}T12:00`;
    if (hour >= 11) return `${today}T19:00`;
  }
  return `${today}T12:00`;
}

/** 새 예약의 처음 종류 — 비행기, 숙소 차례로 아직 없는 것. 둘 다 있거나 이미 여행 중이면 식당·체험 */
function defaultKind(trip?: TripDetail): BookingKind {
  if (!trip) return "flight";
  if (todayDayIndex(trip.days, trip.timezone) > 0) return "activity";
  const has = (k: string) => trip.bookings.some((b) => b.kind === k);
  return !has("flight") ? "flight" : !has("stay") ? "stay" : "activity";
}

export function BookingDialog({
  tripId,
  open,
  onOpenChange: setOpen,
  mode,
}: {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: Mode;
}) {
  // 복제 모드: 편집 중인 예약 값을 그대로 둔 채 "새 예약" 으로 저장 (왕복 항공·연속 숙박).
  const [asCopy, setAsCopy] = useState(false);
  const isEdit = mode.kind === "edit" && !asCopy;
  const createMut = useCreateBooking(tripId);
  const addToDay = useAddToDay({ id: tripId });
  const moveItem = useMoveItem({ id: tripId });
  const updateMut = useUpdateBooking(tripId);
  const deleteMut = useDeleteBooking(tripId);
  const confirm = useConfirm();
  const { show } = useToast();
  const qc = useQueryClient();

  const [kind, setKind] = useState<BookingKind>("flight");
  // 종류별 시간 칸 이름 — 숙소는 체크인/체크아웃, 항공·교통은 출발/도착
  const timeLabels: [string, string] = kind === "stay" ? ["체크인", "체크아웃"] : kind === "activity" ? ["예약 시각", "끝"] : ["출발", "도착"];
  const [title, setTitle] = useState("");
  const [startLocal, setStartLocal] = useState(defaultStartLocal());
  const [endLocal, setEndLocal] = useState<string>("");
  const [location, setLocation] = useState("");
  const [code, setCode] = useState("");
  const [notes, setNotes] = useState("");
  // 왕복 항공권 메일에서 찾은 돌아오는 편 — 켜 두면 저장할 때 같이 추가
  const [returnLeg, setReturnLeg] = useState<ParsedBooking | null>(null);
  const [withReturn, setWithReturn] = useState(true);

  // 시트가 열리는 순간에만 폼을 초기화 (React 권장 "prop 변화 시 state 조정" 패턴 — 렌더 중
  // 이전 값과 비교). effect 로 하면 렌더가 한 번 더 돌고, 열린 동안 백그라운드 refetch 로
  // item 이 바뀔 때마다 입력 중인 값이 덮어써졌음.
  // 적다가 앱이 꺼진 새 예약 — 빈 칸으로 연 새 예약에서만 (빈 밤 채우기·'예약했어?' 는 이미 칸이 정해져 있음)
  const plain = mode.kind === "create" && !mode.gap && !mode.preset;
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    if (open && plain) keepBookingDraft(tripId, { kind, title, start: startLocal, end: endLocal, location, code, notes });
  }, [open, plain, tripId, kind, title, startLocal, endLocal, location, code, notes]);
  function onOpenChange(v: boolean) {
    if (!v && plain) keepBookingDraft(tripId, null);
    setOpen(v);
  }

  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    setAsCopy(false);
    setReturnLeg(null);
    setResumed(false);
    if (!open) {
      // 닫힘 — 아무것도 안 함
    } else if (mode.kind === "create") {
      const trip = qc.getQueryData<TripDetail>(tripKey(tripId));
      const first = mode.gap ? "stay" : defaultKind(trip);
      setKind(first);
      setTitle("");
      if (mode.gap) {
        const out = new Date(`${mode.gap.to}T00:00:00Z`);
        out.setUTCDate(out.getUTCDate() + 1);
        setStartLocal(`${mode.gap.from}T15:00`);
        setEndLocal(`${out.toISOString().slice(0, 10)}T10:00`);
      } else {
        const at = defaultStartLocal(trip);
        setStartLocal(first === "stay" ? `${at.slice(0, 10)}T15:00` : at);
        setEndLocal("");
      }
      setLocation("");
      setCode("");
      setNotes("");
      if (mode.preset) {
        setKind(mode.preset.kind ?? "activity");
        setTitle(mode.preset.title);
        setLocation(mode.preset.location ?? "");
        setNotes(mode.preset.notes ?? "");
        if (mode.preset.date) setStartLocal(`${mode.preset.date}T${mode.preset.time ?? "12:00"}`);
      }
      const left = plain ? readBookingDraft(tripId) : null;
      if (left) {
        setResumed(true);
        setKind(left.kind);
        setTitle(left.title);
        setStartLocal(left.start);
        setEndLocal(left.end);
        setLocation(left.location);
        setCode(left.code);
        setNotes(left.notes);
      }
    } else {
      const b = mode.item;
      setKind(((b.kind as BookingKind) || "flight"));
      setTitle(b.title);
      setStartLocal(bookingIsoToInput(b.startAt, b.localTime));
      setEndLocal(b.endAt ? bookingIsoToInput(b.endAt, b.localTime) : "");
      setLocation(b.location ?? "");
      setCode(b.code ?? "");
      setNotes(b.notes ?? "");
    }
  }

  // 벽시계 시각이라 항공편은 도착 현지 시각이 출발보다 이를 수 있음 (동→서 이동, 예:
  // 도쿄 10:00 출발 → 호놀룰루 전날 22:00 도착). 그래서 항공편은 검사하지 않음.
  const endInvalid =
    kind !== "flight" &&
    endLocal.length > 0 &&
    endLocal < startLocal; // "YYYY-MM-DDTHH:mm" 은 사전순 = 시간순

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle || endInvalid) return show({ variant: "info", title: endInvalid ? "끝나는 시각이 시작보다 일러 — 고치고 저장해 줘" : "제목을 적어야 저장돼" });
    if (kind === "flight" && endLocal && endLocal < startLocal) {
      const ok = await confirm({
        title: "도착이 출발보다 일러. 이대로 저장할까?",
        description: "날짜변경선을 넘는 비행이 아니면 도착 날짜·시간을 다시 확인해줘.",
        confirmLabel: "이대로 저장",
        tone: "warn",
      });
      if (!ok) return;
    }
    const payload = {
      kind,
      title: trimmedTitle,
      startAt: wallClockToIso(startLocal),
      endAt: endLocal ? wallClockToIso(endLocal) : null,
      location: location.trim() || null,
      code: code.trim() || null,
      notes: notes.trim() || null,
    };
    try {
      if (mode.kind === "create" || asCopy) {
        await settleUnlessOffline(createMut.mutateAsync(payload));
        if (returnLeg?.start && withReturn) {
          const leg = returnLeg;
          // 가는 편은 이미 저장됨 — 돌아오는 편이 실패하면 그 내용만 칸에 남겨 다시 누를 수 있게
          setReturnLeg(null);
          try {
            await settleUnlessOffline(
              createMut.mutateAsync({
                kind: "flight",
                title: leg.title ?? "돌아오는 편",
                startAt: wallClockToIso(leg.start!),
                endAt: leg.end ? wallClockToIso(leg.end) : null,
                location: leg.location ?? null,
                code: leg.code ?? null,
                notes: leg.notes ?? null,
              }),
            );
          } catch (err) {
            setEndLocal("");
            setLocation("");
            setCode("");
            setNotes("");
            applyParsed(leg);
            throw err;
          }
        }
      } else {
        await settleUnlessOffline(updateMut.mutateAsync({ id: mode.item.id, ...payload }));
      }
      onOpenChange(false);
      // 고친 것이면 날짜를 바꿨을 때만
      if (mode.kind === "create" || asCopy || bookingIsoToInput(mode.item.startAt, mode.item.localTime).slice(0, 10) !== startLocal.slice(0, 10)) offerPlan();
    } catch {
      /* toast in hook */
    }
  }

  // 저장해 둔 가게를 예약했는데 그날 일정엔 없으면 — 예약한 시각에 바로 넣게
  function offerPlan() {
    const trip = qc.getQueryData<TripDetail>(tripKey(tripId));
    const found = trip && unplannedBooking(trip, { kind, title: title.trim(), date: startLocal.slice(0, 10) }, todayDayIndex(trip.days, trip.timezone));
    if (!found) return;
    const { place, dayIdx, planned } = found;
    const at = startLocal.slice(11, 16);
    const label = placeLabel(place);
    const day = `Day\u00a0${dayIdx + 1}`;
    show({
      variant: "success",
      title: "예약 저장했어",
      description: planned ? `${label} 일정은 Day\u00a0${planned.dayIdx + 1} 에 있어` : `${label} — ${day} 일정엔 아직 없어`,
      action: {
        label: planned ? `${day} 로 옮기기` : "일정에도 넣기",
        onClick: () =>
          planned
            ? moveItem(planned.itemId, planned.dayIdx, dayIdx, `${label} — ${day} ${at} 로 옮겼어`, at)
            : addToDay(place.id, dayIdx, `${label} — ${day} ${at} 에 넣었어`, at),
      },
    });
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
      await settleUnlessOffline(deleteMut.mutateAsync(mode.item.id));
      onOpenChange(false);
    } catch {
      /* toast */
    }
  }

  // paused(오프라인 대기) 는 busy 아님 — 시트 재오픈 시 버튼이 잠기지 않게.
  const pending = isBusy(createMut) || isBusy(updateMut) || isBusy(deleteMut);

  // 예약 메일 붙여넣기로 채운 값 적용 — 찾은 칸만 덮어씀
  function applyParsed(p: ParsedBooking): number {
    const setters: Array<[string | undefined, (v: string) => void]> = [
      [p.title, setTitle],
      [p.start, setStartLocal],
      [p.end, setEndLocal],
      [p.location, setLocation],
      [p.code, setCode],
      [p.notes, setNotes],
    ];
    let n = 0;
    if (p.kind) {
      setKind(p.kind);
      n++;
    }
    for (const [v, set] of setters) {
      if (v) {
        set(v);
        n++;
      }
    }
    return n;
  }
  // 연도가 없는 날짜("12월 20일")는 여행 시작 연도로
  // 제목과 같은 저장해 둔 곳 — 주소를 옮겨 적지 않게
  const savedPlaces =
    kind === "activity" && !location.trim() && title.trim().length >= 2
      ? (qc.getQueryData<TripDetail>(tripKey(tripId))?.places ?? []).filter((p) => p.address && reservedFor([{ kind, title }], [p.name, p.alias])).slice(0, 2)
      : [];
  const tripStart = qc.getQueryData<TripDetail>(tripKey(tripId))?.startDate;
  const tripYear = Number(tripStart?.slice(0, 4)) || new Date().getFullYear();

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      draft={JSON.stringify([title, location, code, notes, ...(mode.kind === "edit" || mode.preset || mode.gap ? [kind, startLocal, endLocal] : [])])}
      draftKey={String(asCopy)}
      unsaved={resumed}
      busy={pending}
      title={isEdit ? "예약 편집" : asCopy ? "복제해서 새 예약" : "새 예약"}
      srDescription={isEdit ? "예약 정보 수정" : "새 예약 추가"}
    >
      <form onSubmit={submit} onKeyDown={enterToNext} className="space-y-5 mt-4">
        {resumed && (
          <p role="status" className="flex items-center justify-between gap-3 text-caption text-[var(--color-text-2)]">
            적다 만 예약을 이어서 열었어
            <button
              type="button"
              className="tap-target shrink-0 font-semibold text-[var(--color-cyan)]"
              onClick={() => {
                setResumed(false);
                for (const set of [setTitle, setLocation, setCode, setNotes, setEndLocal]) set("");
              }}
            >
              비우기
            </button>
          </p>
        )}
        {mode.kind === "create" && (
          <PasteFill
            onFill={([first, second]) => {
              setReturnLeg(second ?? null);
              setWithReturn(true);
              return applyParsed(first);
            }}
            year={tripYear}
            anchor={tripStart}
          />
        )}
        {returnLeg?.start && kind === "flight" && (
          <button
            type="button"
            role="checkbox"
            aria-checked={withReturn}
            onClick={() => setWithReturn(!withReturn)}
            className="pressable w-full flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line-2)] px-3 py-2.5 text-left"
          >
            <span
              aria-hidden
              className={cn(
                "shrink-0 w-5 h-5 rounded-full border flex items-center justify-center",
                withReturn ? "bg-[var(--color-cyan)] border-[var(--color-cyan)] text-[var(--color-app)]" : "border-[var(--color-line-2)]",
              )}
            >
              {withReturn && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body-s font-semibold">돌아오는 편도 같이 추가</span>
              <span className="block text-caption text-[var(--color-text-3)] break-words">
                {[returnLeg.title, returnLeg.code, `${Number(returnLeg.start.slice(5, 7))}.${Number(returnLeg.start.slice(8, 10))} ${returnLeg.start.slice(11)}`].filter(Boolean).join(" · ")}
              </span>
            </span>
          </button>
        )}
        <div>
          <Label>종류</Label>
          {/* 4종류 한 줄 — 폰에선 아이콘을 글자 위로 */}
          <div className="grid grid-cols-4 gap-2 max-[339px]:gap-1.5">
            {KIND_OPTIONS.map(({ key, label, Icon }) => {
              const active = kind === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setKind(key);
                    // 새 숙소: 체크인은 보통 오후 3시 — 시각을 안 건드렸으면(12시·19시 기본값) 15:00 으로
                    if (key === "stay" && mode.kind === "create" && /T(12|19):00$/.test(startLocal)) {
                      setStartLocal(startLocal.replace(/T\d\d:00$/, "T15:00"));
                    }
                  }}
                  className={cn(
                    "pressable tap-target min-w-0 inline-flex flex-col md:flex-row items-center justify-center gap-1 md:gap-1.5 py-2 md:py-2.5 rounded-[var(--radius-md)] border transition-colors text-caption md:text-body-s whitespace-nowrap",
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
            enterKeyHint="next"
            required
            maxLength={200}
            autoFocus={!isEdit}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              kind === "flight"
                ? "예: ICN → NRT"
                : kind === "stay"
                  ? "예: 신주쿠 호텔"
                  : kind === "activity"
                    ? "예: 스시 오마카세 · 팀랩"
                    : "예: 공항철도"
            }
          />
        </div>

        {/* 폰에선 세로로 — 날짜+시각 입력은 반 폭이면 잘려 보임 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="min-w-0">
            <Label htmlFor="bk-start">{timeLabels[0]}</Label>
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
              {timeLabels[1]}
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
        {endInvalid ? (
          <p className="text-micro text-[var(--color-danger)] -mt-3">
            {timeLabels[1]} 시간이 {timeLabels[0]}보다 빠를 수 없어
          </p>
        ) : (
          <>
          <p className="text-micro text-[var(--color-text-4)] -mt-3">
            {kind === "stay"
              ? "바우처에 적힌 현지 시각 그대로 입력"
              : kind === "activity"
                ? "예약한 현지 시각 그대로"
                : "티켓에 적힌 현지 시각 그대로 입력 (출발은 출발지, 도착은 도착지 시각)"}
          </p>
          {kind === "stay" && startLocal && (
            // 체크아웃을 달력으로 한 번 더 고르지 않게 — 체크인 날짜 + N박, 오전 10시 (일본 숙소 흔한 시각)
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="숙박 기간 빠르게">
              <span className="text-micro text-[var(--color-text-3)] mr-0.5">체크아웃</span>
              {[1, 2, 3, 7, 14, 29].map((n) => {
                const d = new Date(`${startLocal.slice(0, 10)}T00:00:00Z`);
                d.setUTCDate(d.getUTCDate() + n);
                const v = `${d.toISOString().slice(0, 10)}T10:00`;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEndLocal(v)}
                    aria-pressed={endLocal === v}
                    className={chipClass(endLocal === v, "px-2")}
                  >
                    {n === 7 ? "1주" : n === 14 ? "2주" : n === 29 ? "한 달" : `${n}박`}
                  </button>
                );
              })}
            </div>
          )}
          </>
        )}

        <div>
          <Label htmlFor="bk-location" optional>
            장소
          </Label>
          <Input
            id="bk-location"
            enterKeyHint="next"
            maxLength={300}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={
              kind === "flight"
                ? "예: 터미널 1"
                : kind === "stay"
                  ? "주소 또는 지역"
                  : kind === "activity"
                    ? "가게·장소"
                    : "정류장"
            }
          />
          {savedPlaces.map((p) => (
            <button key={p.id} type="button" onClick={() => setLocation(p.address!)} className={cn(chipClass(false), "mt-1.5 max-w-full flex items-center gap-1.5")}>
              <MapPin aria-hidden className="shrink-0 w-4 h-4 text-[var(--color-cyan)]" />
              <span className="shrink-0 max-w-[50%] truncate">{placeLabel(p)}</span>
              <span className="min-w-0 truncate text-[var(--color-text-3)]">{shortAddress(p.address!)}</span>
            </button>
          ))}
        </div>

        <div>
          <Label htmlFor="bk-code" optional>
            {kind === "flight" ? "편명" : "예약 코드"}
          </Label>
          <Input
            id="bk-code"
            enterKeyHint="next"
            maxLength={60}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder={kind === "flight" ? "예: OZ102" : "예: ABC1234"}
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
            placeholder="좌석, 무료 취소 3/10까지, 기타…"
          />
        </div>

        <div className="sheet-footer z-10 -mx-5 px-5 pt-2 bg-[var(--color-overlay)] flex gap-2 pt-2">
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
          {isEdit && (
            <Button
              type="button"
              variant="tonal"
              size="md"
              onClick={() => {
                setAsCopy(true);
                // 항공·교통은 구간을 뒤집어 귀국편 초안으로 ("ICN → NRT" → "NRT → ICN") — 붙여넣기는
                // 구간을 제목에 넣으므로 제목·위치 둘 다. 항공 코드는 편명이라 귀국편과 달라 비움.
                if (kind !== "stay" && kind !== "activity") {
                  const flip = (v: string) => {
                    const parts = v.split(/\s*(?:→|->)\s*/);
                    return parts.length === 2 && parts[0] && parts[1] ? `${parts[1]} → ${parts[0]}` : v;
                  };
                  setLocation(flip(location));
                  setTitle(flip(title));
                  if (kind === "flight") setCode("");
                }
              }}
              disabled={pending}
            >
              복제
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
    </DraggableSheet>
  );
}

// 예약 확인 메일·문자에서 편명·날짜·시각·예약번호를 추정해 채움 (채운 뒤 확인·수정).
// 누르면 복사해 둔 글을 바로 읽어 채우고(iOS 는 '붙여넣기' 말풍선을 한 번 더 누름), 못 읽거나 못 알아보면 칸을 펼침.
function PasteFill({ onFill, year, anchor }: { onFill: (p: ParsedBooking[]) => number; year: number; anchor?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const fill = (from: string) => {
    const n = onFill(parseBookings(from.slice(0, 5000), year, anchor));
    if (n > 0) setResult(`${n}칸 채웠어 — 확인하고 저장해`);
    return n;
  };
  const start = async () => {
    if (open) return setOpen(false);
    setResult(null);
    const copied = (await navigator.clipboard?.readText?.().catch(() => "")) ?? "";
    if (copied.trim() && fill(copied) > 0) return;
    setOpen(true);
    if (copied.trim()) setResult("복사한 글에서 예약을 못 찾았어 — 여기에 붙여넣어 봐");
  };
  return (
    <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-line-2)] px-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => void start()}
        className="pressable w-full min-h-11 flex items-center gap-1.5 text-left text-caption text-[var(--color-text-2)]"
      >
        <ClipboardPaste aria-hidden className="w-4 h-4 shrink-0" />
        복사한 예약 메일로 채우기
      </button>
      {open && (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={5000}
            placeholder="항공·숙소·열차·식당·입장권 예약 확인 메일이나 문자 내용을 그대로 붙여넣어"
            aria-label="예약 메일 내용"
            className="w-full rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-line)] p-2 text-body-s outline-none focus:border-[var(--color-cyan)]"
          />
          <button
            type="button"
            disabled={!text.trim()}
            onClick={() => {
              if (fill(text) > 0) setOpen(false);
              else setResult("알아볼 수 있는 내용이 없어");
            }}
            className="pressable tap-target mt-1.5 mb-2.5 px-4 h-9 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-caption disabled:opacity-40"
          >
            채우기
          </button>
        </>
      )}
      {result && (
        <p role="status" className="pb-2.5 text-micro text-[var(--color-text-3)]">
          {result}
        </p>
      )}
    </div>
  );
}
