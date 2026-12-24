"use client";

// Place + DayItem 통합 편집 시트.
// 한 row 의 정보를 한 곳에서 편집 — 이름·주소는 검색 결과에서 자동 채워지므로 read-only.
// 대신 별명(alias)으로 목록에 보일 이름을 직접 정할 수 있음.
import { holdInPlace } from "@/lib/hold-in-place";
import { AfterOpen } from "@/components/ui/after-open";
import { shortTitle } from "@/lib/day-title";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { keepMemoDraft, readMemoDraft } from "@/lib/memo-draft";
import { looksLikeMapsUrl } from "@/lib/maps-url";
import { cashOnly, irregularClosed, toggleIrregularClosed, closedDays, closedOn, closesBeforeEnd, fitHours, hasHolidayShift, markedReservation, needsReservation, museumMaybeClosed, openHours, outsideHours, toggleClosedDay, toggleHolidayShift, toggleCashOnly, toggleReservation } from "@/lib/weekday-notes";
import { shutOn } from "@/lib/year-end";
import {
  useUpdateDayItem,
  useUpdatePlace,
  type TripDetail,
  settleUnlessOffline,
  isBusy,
} from "@/lib/hooks/use-trip-data";
import {
  Button,
  chipClass,
  Input,
  Textarea,
  Label,
  DraggableSheet,
} from "@/components/ui";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { formatDayMarker } from "@/lib/trip-helpers";
import { holidayOn } from "@/lib/holidays";
import { catColor, type Category } from "./plan-view-helpers";

const CATEGORY_OPTIONS: ReadonlyArray<{ value: Exclude<Category, null>; label: string }> = [
  { value: "food", label: "맛집" },
  { value: "cafe", label: "카페" },
  { value: "sight", label: "명소" },
  { value: "stay", label: "숙소" },
  { value: "etc", label: "기타" },
];

type Props = {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  item: TripDetail["days"][number]["items"][number] | null;
  place: TripDetail["places"][number] | null;
  // 다른 날로 옮기기·일정에서 빼기 (Plan 뷰가 제공). 없으면 섹션 숨김.
  days?: TripDetail["days"];
  // 직전 일정 종료 + 이동 시간으로 계산한 시작 시각 제안 (시간이 비었을 때 칩으로)
  suggestedStart?: string | null;
  /** 이 날 같은 이름의 식당·체험 예약 시각 (예약 탭) — 일정 시각과 다르면 맞추는 칩 */
  reservedAt?: string | null;
  /** startTime: 시트에서 고친 시각 — 옮긴 날의 시간순 자리를 그 시각으로 */
  onMoveToDay?: (itemId: number, dayId: number, startTime?: string | null) => void;
  onRemoveFromDay?: (itemId: number) => void;
  /** 같은 장소를 다른 날에도 — 단골 가게·헬스장·코인세탁 (시각·소요는 지금 일정과 같게) */
  onAddToDay?: (placeId: number, dayId: number, startTime: string | null, durationMin: number | null) => (() => void) | undefined;
  /** 일본 여행 — 휴무 칩 옆 '공휴일이면 다음 날' (미술관 관례) */
  japan?: boolean;
  /** 그날 묵는 곳에서 갈 만한 거리인지 — 옮길 날 달력에서 다른 도시에 있는 날을 흐리게 */
  reach?: (p: TripDetail["places"][number], iso: string) => boolean;
};

export function DayItemDialog({
  tripId,
  open,
  onOpenChange: setOpen,
  item,
  place,
  days,
  suggestedStart,
  reservedAt,
  onMoveToDay,
  onRemoveFromDay,
  onAddToDay,
  japan,
  reach,
}: Props) {
  const currentDayId = days?.find((d) => d.items.some((it) => it.id === item?.id))?.id;
  const updateItem = useUpdateDayItem(tripId);
  const updatePlace = useUpdatePlace(tripId);
  const [startTime, setStartTime] = useState("");
  const [durationMin, setDurationMin] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [alias, setAlias] = useState("");
  const [link, setLink] = useState("");
  const [category, setCategory] = useState<Category>(null);
  // 아래 달력: 옮기기 / 다른 날에도 넣기
  const [again, setAgain] = useState(false);
  // 이 시트에서 넣은 날 → 취소 함수 (다시 누르면 뺌)
  const [added, setAdded] = useState<Record<number, () => void>>({});

  // 시트가 열리는 순간에만 폼을 초기화 (React 권장 "prop 변화 시 state 조정" 패턴 — 렌더 중
  // 이전 값과 비교). effect 로 하면 렌더가 한 번 더 돌고, 열린 동안 백그라운드 refetch 로
  // item 이 바뀔 때마다 입력 중인 값이 덮어써졌음.
  const [resumed, setResumed] = useState(false); // 적다가 앱이 꺼진 메모를 되살림
  const placeId = place?.id;
  const savedNotes = place?.notes ?? "";
  useEffect(() => {
    if (open && placeId != null) keepMemoDraft(placeId, savedNotes, notes);
  }, [open, placeId, savedNotes, notes]);
  function onOpenChange(v: boolean) {
    if (!v && placeId != null) keepMemoDraft(placeId, savedNotes, null);
    setOpen(v);
  }

  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setStartTime(item?.startTime ?? "");
      setDurationMin(item?.durationMin != null ? String(item.durationMin) : "");
      const left = place ? readMemoDraft(place.id, savedNotes) : null;
      setNotes(left ?? savedNotes);
      setResumed(left !== null);
      setAlias(place?.alias ?? "");
      setLink(place?.link ?? "");
      setCategory((place?.category as Category) ?? null);
      setAgain(false);
      setAdded({});
    }
  }

  function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    return save();
  }
  /** placeOnly: 일정에서 뺀 뒤 — 시간은 버리고 장소에 적은 것(메모·별명)만 */
  async function save(placeOnly = false) {
    if (!place) return;
    const dur = durationMin.trim() ? Number.parseInt(durationMin, 10) : null;
    const nextNotes = notes.trim() || null;
    const nextAlias = alias.trim() || null;
    const notesChanged = nextNotes !== (place.notes ?? null);
    const aliasChanged = nextAlias !== (place.alias ?? null);
    // 스킴 없이 붙여넣은 링크(blog.naver.com/...)는 https 로 보정
    const trimmedLink = link.trim();
    const nextLink = trimmedLink
      ? /^https?:\/\//i.test(trimmedLink)
        ? trimmedLink
        : `https://${trimmedLink}`
      : null;
    const linkChanged = nextLink !== (place.link ?? null);
    const categoryChanged = category !== ((place.category as Category) ?? null);
    // 위치 없이 넣은 장소 + 구글 지도 링크 → 링크에서 좌표를 읽어 지도·길찾기에 쓰이게
    let coords: { lat: number; lng: number } | null = null;
    if (linkChanged && nextLink && place.lat == null && looksLikeMapsUrl(nextLink)) {
      try {
        const res = await fetch("/api/places/from-url", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url: nextLink }),
        });
        const data = (await res.json().catch(() => null)) as { lat: number | null; lng: number | null } | null;
        if (res.ok && data?.lat != null && data.lng != null) coords = { lat: data.lat, lng: data.lng };
      } catch {
        /* 오프라인 — 링크만 저장 */
      }
    }
    const placeChanged = notesChanged || aliasChanged || linkChanged || categoryChanged;
    try {
      const nextStart = startTime.trim() || null;
      const nextDur = dur != null && Number.isFinite(dur) ? dur : null;
      // 바뀐 것만 전송 — 같은 여행의 저장은 순서대로 하나씩 나가므로 불필요한 요청이 뒤 저장을 늦춤
      // 날짜 미정 장소는 item 없이 열림 — 메모·별명·종류·링크만
      const itemChanged =
        !!item && !placeOnly && (nextStart !== (item.startTime ?? null) || nextDur !== (item.durationMin ?? null));
      const sending = Promise.all([
        itemChanged
          ? updateItem.mutateAsync({ id: item!.id, startTime: nextStart, durationMin: nextDur })
          : Promise.resolve(),
        placeChanged
          ? updatePlace.mutateAsync({
              id: place.id,
              ...(notesChanged ? { notes: nextNotes } : {}),
              ...(aliasChanged ? { alias: nextAlias } : {}),
              ...(linkChanged ? { link: nextLink } : {}),
              ...(coords ?? {}),
              ...(categoryChanged ? { category } : {}),
            })
          : Promise.resolve(),
      ]);
      if (!itemChanged && !placeChanged) {
        onOpenChange(false);
        return;
      }
      await settleUnlessOffline(sending);
      onOpenChange(false);
    } catch {
      /* toast from hook */
    }
  }

  // 요일별 영업시간("토·일 10-22")은 이 일정이 있는 날 기준
  const dayIso = days?.find((d) => d.id === currentDayId)?.date.slice(0, 10);
  const firstOpen = openHours(notes, dayIso)[0]?.open;
  const openAt =
    firstOpen == null ? null : `${String(Math.floor(firstOpen / 60)).padStart(2, "0")}:${String(firstOpen % 60).padStart(2, "0")}`;
  const has = (d: TripDetail["days"][number]) => d.items.some((it) => it.placeId === place?.id);
  // 옮기기는 한 번이면 끝(시트 닫기), 다른 날에도 넣기는 이어서 여러 날
  const pickDay = (dayId: number) => {
    if (!item) return;
    if (again && place) {
      const undo = added[dayId] ?? onAddToDay?.(place.id, dayId, item.startTime, item.durationMin);
      if (added[dayId]) undo?.();
      setAdded((m) => {
        const next = { ...m };
        if (m[dayId] || !undo) delete next[dayId];
        else next[dayId] = undo;
        return next;
      });
      return;
    }
    // 소요 시간을 잘못 적었으면(음수·하루 넘게) 저장 버튼과 똑같이 막기
    if ((document.getElementById("di-dur") as HTMLInputElement | null)?.form?.reportValidity() === false) return;
    // 적던 시간·메모도 같이 저장 (저장이 끝나면 시트를 닫음) — 옮기면 다 사라졌음
    onMoveToDay?.(item.id, dayId, startTime.trim() || null);
    void save();
  };
  const pending = isBusy(updateItem) || isBusy(updatePlace);

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      maxHeightDvh={88}
      busy={pending}
      unsaved={resumed}
      draft={JSON.stringify([startTime, durationMin, notes.trim(), alias.trim(), link.trim(), category])}
      title={
        <span className="block truncate">
          {place ? placeLabel(place) : "항목 편집"}
        </span>
      }
      srDescription="별명·시간·소요시간·메모 편집."
    >
      {place && placeSubLabel(place) && (
        <p className="text-micro text-[var(--color-text-4)] mt-1 truncate">
          {placeSubLabel(place)}
        </p>
      )}

      <form onSubmit={submit} className="space-y-4 mt-4">
        {/* 이 날이 휴무(메모의 휴무 요일)면 — 문 여는 가장 가까운 뒷날로 한 번에 */}
        {(() => {
          if (!item || !days || !onMoveToDay) return null;
          const cur = days.findIndex((d) => d.id === currentDayId);
          // 적고 있는 메모 기준 + 발표된 연말연시 휴관
          const closed = (iso: string) => (place ? shutOn({ ...place, notes }, iso) : closedOn(notes, iso));
          if (cur < 0 || !closed(days[cur].date.slice(0, 10))) return null;
          const shut = (iso: string) => closed(iso) || (!!japan && !!place && museumMaybeClosed(place, iso));
          const to = days.findIndex((d, i) => i > cur && !shut(d.date.slice(0, 10)));
          return (
            <p role="status" className="flex items-center gap-2 text-caption font-semibold text-[var(--color-danger)]">
              <span className="flex-1 min-w-0">이 날은 휴무야</span>
              {to >= 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    // 방금 적은 휴무 메모를 보고 뜨는 버튼 — 옮기고 나서 적은 것도 저장 (저장이 끝나면 시트를 닫음)
                    onMoveToDay(item.id, days[to].id, startTime.trim() || null);
                    void submit(e);
                  }}
                  className="pressable tap-target shrink-0 px-2.5 h-8 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-micro"
                >
                  Day {to + 1} · {formatDayMarker(days[to].date)}요일로 옮기기
                </button>
              )}
            </p>
          );
        })()}
        <div>
          <Label htmlFor="di-alias" optional>
            별명
          </Label>
          <Input
            id="di-alias"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            maxLength={100}
            enterKeyHint="done"
            // 원래 이름을 placeholder 로 — 비워두면 이 이름이 그대로 쓰인다는 힌트.
            placeholder={place?.name ? `예: 우리 숙소 (기본: ${place.name})` : "예: 우리 숙소"}
          />
        </div>

        {/* 날짜 미정 장소(item 없음)는 시간·소요 없이 */}
        {item && (
        <>
        {/* type=time / number 외관을 globals.css 에서 normalize 했으므로
            모바일에서도 2열 배치 가능. */}
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <Label htmlFor="di-time">시작 시간 (현지)</Label>
            <Input
              id="di-time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
            {startTime && (
              <button
                type="button"
                onClick={() => setStartTime("")}
                className="pressable min-h-10 pr-4 text-micro text-[var(--color-text-3)]"
              >
                시간 지우기
              </button>
            )}
            {reservedAt && startTime !== reservedAt && (
              <button
                type="button"
                onClick={() => setStartTime(reservedAt)}
                className="pressable tap-target mt-1.5 mr-2 text-micro font-semibold text-[var(--color-cyan)]"
              >
                예약 시각 {reservedAt} 넣기
              </button>
            )}
            {/* 제안이 없거나 영업시간 밖이면 — 메모의 여는 시각 (오픈런) */}
            {!startTime && openAt && (!suggestedStart || outsideHours(notes, suggestedStart, dayIso)) && (
              <button
                type="button"
                onClick={() => setStartTime(openAt)}
                className="pressable tap-target mt-1.5 text-micro text-[var(--color-cyan)]"
                title="메모의 영업시간"
              >
                여는 시각 {openAt} 넣기
              </button>
            )}
            {!startTime && suggestedStart && !outsideHours(notes, suggestedStart, dayIso) && (
              <button
                type="button"
                onClick={() => setStartTime(suggestedStart)}
                className="pressable tap-target mt-1.5 text-micro text-[var(--color-cyan)]"
                title="직전 일정 끝 + 이동 시간"
              >
                제안 {suggestedStart} 넣기
              </button>
            )}
          </div>
          <div className="min-w-0">
            <Label htmlFor="di-dur">소요 (분)</Label>
            <Input
              id="di-dur"
              type="number"
              inputMode="numeric" // 아이폰 숫자판
              min={0}
              max={1440}
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
              placeholder="예: 90"
            />
          </div>
        </div>
        {/* 메모에 적은 영업시간 밖이면 바로 알려 줌 */}
        {(() => {
          const h = outsideHours(notes, startTime || null, dayIso);
          const stay = Number.parseInt(durationMin, 10) || null;
          const left = h ? null : closesBeforeEnd(notes, startTime || null, stay, dayIso);
          if (!h && left == null) return null;
          const fit = fitHours(notes, startTime || null, stay, dayIso);
          return (
            <div className="-mt-2 flex items-center gap-2">
              <p className="flex-1 min-w-0 text-micro font-semibold text-[var(--color-amber)]">
                {h ? `${startTime} 엔 닫혀 있어 — ${h}` : `${left}분 뒤 닫아 — 머무는 ${durationMin}분보다 짧아`}
              </p>
              {fit && (
                <button
                  type="button"
                  onClick={() => setStartTime(fit)}
                  className="pressable shrink-0 h-9 px-3 rounded-full border border-[var(--color-cyan)] text-caption font-semibold text-[var(--color-cyan)] tabular-nums"
                >
                  {fit} 로 맞추기
                </button>
              )}
            </div>
          );
        })()}
        {/* 자주 쓰는 소요 시간 — 숫자 키패드 대신 탭 한 번 */}
        <div className="-mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="소요 시간 빠르게">
          <span className="text-micro text-[var(--color-text-3)] mr-0.5">소요</span>
          {[30, 60, 90, 120, 180].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setDurationMin(durationMin === String(m) ? "" : String(m))}
              aria-pressed={durationMin === String(m)}
              className={chipClass(durationMin === String(m), "px-2 font-mono")}
            >
              {m < 60 ? `${m}분` : `${m / 60}시간`}
            </button>
          ))}
        </div>
        </>
        )}

        {/* 메모의 휴무·영업시간이 이 일정과 안 맞으면 위에 경고 줄이 생김 — 쓰던 칸·누른 버튼이 밀리지 않게 */}
        <div onInputCapture={(e) => holdInPlace(e.target as Element, 200)} onClickCapture={(e) => holdInPlace(e.target as Element, 200)}>
          <Label htmlFor="di-notes" optional>
            메모
          </Label>
          {resumed && (
            <p role="status" className="flex items-center justify-between gap-3 mb-1.5 text-caption text-[var(--color-text-2)]">
              적다 만 메모를 이어서 열었어
              <button
                type="button"
                className="tap-target shrink-0 font-semibold text-[var(--color-cyan)]"
                onClick={() => {
                  setNotes(savedNotes);
                  setResumed(false);
                }}
              >
                되돌리기
              </button>
            </p>
          )}
          <Textarea
            id="di-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            // '휴무: 화' 줄이 있으면 그 요일 일정에 정기휴일 경고 (lib/weekday-notes)
            placeholder={"추천 메뉴, 예약 정보…\n휴무: 화 · 영업: 11:00-21:00  ← 적어 두면 그날·그 시각 일정에 경고\n구글 지도의 영업시간 표를 그대로 붙여 넣어도 돼"}
          />
          {/* 정기휴일(定休日) 탭으로 — 메모에 '휴무: 월·화' 줄을 써 줌 */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="휴무 요일·예약·현금·영업시간">
            <span className="text-micro text-[var(--color-text-3)] mr-0.5">휴무</span>
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
              const on = closedDays(notes).includes(wd);
              return (
                <button
                  key={wd}
                  type="button"
                  onClick={() => setNotes(toggleClosedDay(notes, wd))}
                  aria-pressed={on}
                  className={chipClass(on, "px-2")}
                >
                  {"일월화수목금토"[wd]}
                </button>
              );
            })}
            {/* 不定休 — 요일이 정해지지 않은 가게. 가는 날 '가기 전 확인' 으로 알려 줌 */}
            <button
              type="button"
              onClick={() => setNotes(toggleIrregularClosed(notes))}
              aria-pressed={irregularClosed(notes)}
              className={chipClass(irregularClosed(notes), "px-2")}
            >
              부정기
            </button>
            {japan && closedDays(notes).length > 0 && (
              <button
                type="button"
                onClick={() => setNotes(toggleHolidayShift(notes))}
                aria-pressed={hasHolidayShift(notes)}
                className={chipClass(hasHolidayShift(notes), "px-2")}
              >
                공휴일이면 다음 날
              </button>
            )}
            {/* 인기 식당·전망대 — 2주 전부터 Today 가 '예약했어?' */}
            <button
              type="button"
              onClick={() => setNotes(toggleReservation(notes))}
              aria-pressed={markedReservation(notes)}
              className={chipClass(markedReservation(notes), "px-2")}
            >
              예약 필요
            </button>
            {needsReservation(notes) && (
              <button type="button" onClick={() => setNotes(`${notes.replace(/\n+$/, "")}\n예약 완료`)} className={chipClass(false, "px-2 border-[var(--color-cyan)] text-[var(--color-cyan)]")}>
                예약했어
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotes(toggleCashOnly(notes))}
              aria-pressed={cashOnly(notes)}
              className={chipClass(cashOnly(notes), "px-2")}
            >
              현금만
            </button>
            {/* 예약 필요인 곳 — 판매 시작일(지브리는 전달 10일)을 적을 줄. 뒤에 2/10 만 치면 됨 */}
            {markedReservation(notes) && !/예약\s*오픈|予約開始/.test(notes) && (
              <button
                type="button"
                onClick={() => {
                  setNotes(`${notes.replace(/\n+$/, "")}\n예약 오픈: `);
                  document.getElementById("di-notes")?.focus();
                }}
                className={chipClass(false, "px-2")}
              >
                예약 오픈일
              </button>
            )}
            {/* '영업: ' 줄을 깔아 주고 커서를 메모로 — 뒤에 11-21 만 치면 됨 */}
            {!/영업|営業/.test(notes) && (
              <button
                type="button"
                onClick={() => {
                  setNotes(notes.trim() ? `${notes.replace(/\n+$/, "")}\n영업: ` : "영업: ");
                  document.getElementById("di-notes")?.focus();
                }}
                className={chipClass(false, "px-2")}
              >
                영업시간
              </button>
            )}
          </div>
        </div>

        {/* 종류 — 추가할 때 자동 추정이라 틀릴 수 있음 (행 왼쪽 색 막대·지도 구분에 쓰임) */}
        <div>
          <Label>종류</Label>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="장소 종류">
            {CATEGORY_OPTIONS.map((c) => {
              const active = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCategory(active ? null : c.value)}
                  className="pressable tap-target inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[var(--radius-pill)] text-caption border transition-colors"
                  style={
                    active
                      ? { borderColor: catColor(c.value), background: `color-mix(in oklab, ${catColor(c.value)} 18%, transparent)`, color: "var(--color-text)" }
                      : { borderColor: "var(--color-line-2)", color: "var(--color-text-3)" }
                  }
                >
                  <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: catColor(c.value) }} />
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label htmlFor="di-link" optional>
            링크
          </Label>
          <Input
            id="di-link"
            // type=url 이면 스킴 없는 붙여넣기(blog.naver.com/…)를 브라우저가 막음 → text + url 키보드
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder={place?.lat == null ? "구글 지도 공유 링크 → 위치도 채워짐" : "블로그·메뉴·예약 페이지"}
          />
          {place?.lat == null && (
            <p className="mt-1 text-micro text-[var(--color-text-3)]">
              위치가 없는 장소야. 구글 지도 앱에서 공유 → 링크 복사해서 붙여넣으면 지도·길찾기에 나와.
            </p>
          )}
        </div>

        {/* 저장은 시트 아래에 붙여 둠 — 메모·종류·링크 아래까지 스크롤하지 않아도 */}
        <div className="sheet-footer z-10 -mx-5 px-5 pt-2 bg-[var(--color-overlay)] flex gap-2">
          {/* 옮기는 달력은 한참 아래라 있는 줄 몰랐음 */}
          {item && days && days.length > 1 && onMoveToDay && (
            <Button type="button" variant="tonal" size="md" onClick={() => document.getElementById("di-move")?.scrollIntoView({ block: "start", behavior: "smooth" })}>
              다른 날로
            </Button>
          )}
          <Button type="submit" size="md" className="flex-1" disabled={pending}>
            {pending ? "저장 중…" : "저장"}
          </Button>
        </div>
      </form>

      {/* 다른 날로 옮기기 — 긴 일정에서 드래그 대신 (Wanderlog "Move to day"). 적던 시간·메모도 같이 저장. */}
      {item && days && (onMoveToDay || onRemoveFromDay) && (
        <section id="di-move" className="mt-6 pt-5 border-t border-[var(--color-line)] scroll-mt-2">
          <AfterOpen minHeight={days.length >= 8 ? 340 : 120}>
          {onMoveToDay && days.length > 1 && (
          <>
          {onAddToDay && place ? (
            <div role="radiogroup" aria-label="다른 날" className="flex gap-1.5 mb-1.5">
              {[false, true].map((v) => (
                <button key={String(v)} type="button" role="radio" aria-checked={again === v} onClick={() => setAgain(v)} className={chipClass(again === v)}>
                  {v ? "다른 날에도 넣기" : "다른 날로 옮기기"}
                </button>
              ))}
            </div>
          ) : (
            <h3 className="text-caption font-semibold text-[var(--color-text-3)] mb-2">다른 날로 옮기기</h3>
          )}
          {again && (
            <p className="text-micro text-[var(--color-text-3)] mb-2">
              넣을 날을 모두 눌러 (다시 누르면 빼기){item.startTime && ` — ${item.startTime} 그대로`}
            </p>
          )}
          {days.length >= 8 ? (
            // 긴 여행: 요일 맞춘 달력 격자 — 30개 칩이 끝없이 이어지던 것
            <div className="grid grid-cols-7 gap-1" role="group" aria-label="옮길 날짜">
              {["일", "월", "화", "수", "목", "금", "토"].map((w) => (
                <div key={w} aria-hidden className="text-center text-micro text-[var(--color-text-4)] pb-0.5">
                  {w}
                </div>
              ))}
              {Array.from({ length: new Date(days[0].date).getUTCDay() }, (_, i) => (
                <div key={`pad${i}`} aria-hidden />
              ))}
              {days.map((d, i) => {
                const current = d.id === currentDayId;
                const dt = new Date(d.date);
                // 이 장소가 쉬는 날 (메모의 휴무 요일·일본 미술관 월요일) — 그날로 옮기지 않게
                const iso = d.date.slice(0, 10);
                const shut = !!place && (shutOn(place, iso) || (!!japan && museumMaybeClosed(place, iso)));
                const hol = japan ? holidayOn("Asia/Tokyo", iso)?.kind : undefined;
                // 그날엔 다른 도시에 묵음 (오사카 장소를 후쿠오카 날로) — 누를 순 있되 점선·흐린 글씨로
                const far = !!place && !!reach && !reach(place, iso);
                return (
                  <button
                    key={d.id}
                    type="button"
                    disabled={current || (again && has(d) && !added[d.id])}
                    onClick={() => pickDay(d.id)}
                    aria-label={`Day ${i + 1} ${formatDayMarker(d.date)} ${again ? (added[d.id] ? "에서 빼기" : has(d) ? "에 이미 있음" : "에도 넣기") : "로 옮기기"}${d.title ? ` — ${d.title}` : ""}, ${d.items.length > 0 ? `${d.items.length}곳` : "빈 날"}${shut ? " (휴무)" : ""}${far ? " (다른 도시)" : ""}`}
                    className={cn(
                      "pressable h-11 flex flex-col items-center justify-center rounded-[var(--radius-sm)] leading-tight",
                      current
                        ? "bg-[var(--color-cyan)] text-[var(--color-app)] font-bold"
                        : again && has(d)
                          ? "border border-[var(--color-cyan)] text-[var(--color-cyan)]"
                          : far
                            ? "border border-dashed border-[var(--color-line-2)] text-[var(--color-text-4)]"
                            : "border border-[var(--color-line-2)] text-[var(--color-text-2)] hover:bg-[var(--color-elevated)]",
                    )}
                  >
                    <span
                      className={cn(
                        "text-caption tabular-nums",
                        !current && hol === "holiday" && "text-[var(--color-danger)]",
                        !current && hol === "season" && "text-[var(--color-amber)]",
                        shut && !current && "text-[var(--color-danger)] line-through",
                      )}
                    >
                      {dt.getUTCDate() === 1 || i === 0 ? `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}` : dt.getUTCDate()}
                    </span>
                    {/* 이름 지은 날은 짧은 이름(하코네), 아니면 몇 곳 넣었는지 — 빈칸이면 빈 날 */}
                    <span className={cn("max-w-full truncate px-px text-[10px] tabular-nums", current ? "" : "text-[var(--color-text-3)]")}>
                      {(d.title && shortTitle(d.title)) || (d.items.length > 0 ? `${d.items.length}곳` : "\u00a0")}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {days.map((d, i) => {
                const current = d.id === currentDayId;
                return (
                  <button
                    key={d.id}
                    type="button"
                    disabled={current || (again && has(d) && !added[d.id])}
                    onClick={() => pickDay(d.id)}
                    aria-label={`Day ${i + 1} ${formatDayMarker(d.date)} ${again ? (added[d.id] ? "에서 빼기" : has(d) ? "에 이미 있음" : "에도 넣기") : "로 옮기기"}`}
                    className={
                      current
                        ? "px-2.5 h-8 rounded-[var(--radius-pill)] text-micro font-mono font-bold bg-[var(--color-cyan)] text-[var(--color-app)]"
                        : again && has(d)
                        ? "px-2.5 h-8 rounded-[var(--radius-pill)] text-micro font-mono border border-[var(--color-cyan)] text-[var(--color-cyan)]"
                        : "pressable tap-target px-2.5 h-8 rounded-[var(--radius-pill)] text-micro font-mono border border-[var(--color-line-2)] text-[var(--color-text-2)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]"
                    }
                  >
                    D{i + 1} · {formatDayMarker(d.date)}
                  </button>
                );
              })}
            </div>
          )}
          </>
          )}
          {onRemoveFromDay && (
            <button
              type="button"
              onClick={() => {
                onRemoveFromDay(item.id);
                void save(true);
              }}
              className="pressable tap-target mt-3 text-caption text-[var(--color-text-3)] hover:text-[var(--color-text)] underline-offset-4 hover:underline"
            >
              일정에서 빼기 (장소는 &ldquo;날짜 미정&rdquo;으로)
            </button>
          )}
          </AfterOpen>
        </section>
      )}
    </DraggableSheet>
  );
}
