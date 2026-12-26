"use client";

// Day 내 한 row + 드래그 미리보기 + grip 아이콘.
// dnd-kit 의 useDroppable / useDraggable 를 사용하므로 plan-view 의 DndContext 안에서만 렌더.
//
// callback prop 들은 "인자 받는" 형태 — 자식이 자기 정보(item.id / place.id 등)로 호출.
// 이렇게 하면 부모가 useCallback 으로 한 번만 만들어 안정적으로 prop 전달 가능 →
// React.memo 가 실제로 props 변경을 skip 할 수 있음.
import { holdInPlace } from "@/lib/hold-in-place";
import { needsReservation } from "@/lib/weekday-notes";
import { ArrowRight, MapPin } from "lucide-react";
import { memo } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { SwipeRow } from "@/components/ui";
import { cn, safeHttpUrl } from "@/lib/utils";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import {
  catColor,
  type Category,
  type DragSource,
  type ItemTimeState,
} from "./plan-view-helpers";
import { DirectionsMenu } from "./directions-menu";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { formatKm, walkMinutes } from "@/lib/geo";
import { addMinutes } from "@/lib/time-order";

// 6점 grip 핸들 아이콘. Notion / Linear 패턴 (2 columns × 3 rows).
export function GripIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <circle cx="6" cy="3.5" r="1.25" />
      <circle cx="10" cy="3.5" r="1.25" />
      <circle cx="6" cy="8" r="1.25" />
      <circle cx="10" cy="8" r="1.25" />
      <circle cx="6" cy="12.5" r="1.25" />
      <circle cx="10" cy="12.5" r="1.25" />
    </svg>
  );
}

type RowProps = {
  item: TripDetail["days"][number]["items"][number];
  index: number;
  // 이전 장소에서 이 장소까지 직선거리(km). 첫 항목·좌표 없음 = null/undefined.
  legKm?: number | null;
  // 앞 일정보다 이른 시각 — 시간 칩을 amber 로
  timeWarning?: boolean;
  // 장소 메모의 '휴무: 화' 가 이 Day 요일과 겹침 — 가 보니 닫혀 있는 일 막기
  /** 휴무 경고 문구 (메모의 휴무 요일·미술관 월요일 휴관) */
  closed?: string;
  /** closed 가 추정(미술관 월요일 휴관)이면 주황 */
  closedGuess?: boolean;
  /** 영업시간·예약에 맞는 시각 — 있으면 한 번에 맞추는 버튼 */
  fitTime?: string;
  onFitTime?: (itemId: number, time: string) => void;
  accent: string;
  place: TripDetail["places"][number];
  selected: boolean;
  // Today 탭: 시간 기반 상태. undefined = 적용 안 함 (Plan 탭 기본 노말).
  timeState?: ItemTimeState;
  // Today 탭: 방문체크·별점 인터랙션 활성. Plan 탭: read-only 표시만.
  recordMode?: boolean;
  /** 예약 탭에 이곳 예약이 있음 */
  reserved?: boolean;
  /** 다녀왔어 체크·별점을 누를 수 있나 — Today 탭, 그리고 Plan 탭의 오늘·지난 날(며칠 뒤에 정리) */
  canCheck?: boolean;
  onRegisterRef: (placeId: number, el: HTMLLIElement | null) => void;
  onEdit: (itemId: number, placeId: number) => void;
  onFocusMap: (placeId: number) => void;
  onDelete: (placeId: number, placeName: string, itemId?: number) => void;
  // recordMode === true 일 때만 호출됨. visitedAt 토글 (null ↔ NOW), rating 1-5 set.
  onToggleVisited?: (itemId: number) => void;
  onSetRating?: (itemId: number, rating: number | null) => void;
};

function DayItemRowImpl({
  item,
  index,
  legKm,
  timeWarning,
  closed,
  closedGuess,
  fitTime,
  onFitTime,
  reserved,
  accent,
  place,
  selected,
  timeState,
  recordMode,
  canCheck = !!recordMode,
  onRegisterRef,
  onEdit,
  onFocusMap,
  onDelete,
  onToggleVisited,
  onSetRating,
}: RowProps) {
  const hasCoord = place.lat != null && place.lng != null;
  const label = placeLabel(place);
  // 메모: 편집 시트가 저장하는 place.notes 가 주, 예전 데이터의 DayItem.memo 도 표시.
  const memo = (place.notes ?? item.memo ?? "").trim();
  // 바로 위 경고와 같은 말, 이미 예약한 곳의 '예약 필요' 는 빼고
  const memoLines = memo ? memo.split(/\n+/).filter((l) => l.trim() !== closed && !(l.trim() === "예약 필요" && (reserved || !needsReservation(memo)))) : [];
  const memoPreview = memoLines.map((l) => l.trim()).join(" · ");
  // 메모가 있으면 주소 줄은 뺌 (시트에 있음) — 줄이 좁아 둘 다 잘렸는데, 가서 볼 건 적어 둔 메모. 별명의 원래 이름은 간판과 맞춰 봐야 해서 남김
  const subLabel = memoPreview && !place.alias?.trim() ? null : placeSubLabel(place);
  return (
    <DragShell
      item={item}
      place={place}
      label={label}
      legKm={legKm}
      lit={selected || timeState === "now"}
      past={timeState === "past"}
      onRegisterRef={onRegisterRef}
      onEdit={onEdit}
      onDelete={onDelete}
    >
          <span
            className="font-mono font-bold text-body-s tabular-nums select-none w-5 text-center shrink-0 self-start mt-0.5"
            style={{ color: accent }}
          >
            {index + 1}
          </span>
          <span
            className="w-1 self-stretch rounded-full shrink-0 my-0.5"
            style={{ background: catColor(place.category as Category) }}
            aria-hidden
          />
          {/* 메타 3줄: 장소명 / 주소 / 시간. 주소·메모 없으면 해당 줄 omit. */}
          <div className="flex-1 min-w-0">
            <div
              className={cn(
                "text-body-s font-medium line-clamp-2 leading-tight",
                // 다녀온 곳만 — 시각이 지났다고 그으면 못 간 곳도 다녀온 것처럼 보였음
                timeState && item.visitedAt && "line-through",
              )}
            >
              {label}
            </div>
            {subLabel && (
              <div className="text-micro text-[var(--color-text-3)] truncate mt-0.5 leading-tight">
                {subLabel}
              </div>
            )}
            {/* 메모 첫 줄 미리보기 — 편집 시트의 "메모"(place.notes). 예전엔 목록에서 안 보여서
                숙소 주소·예약 정보 같은 걸 적어도 매번 시트를 열어야 했음. */}
            {closed && (
              <div
                className={cn(
                  "text-micro font-semibold mt-0.5 leading-tight",
                  // 메모에 적은 휴무는 확정(빨강), 미술관 월요일 휴관은 추정(주황)
                  closedGuess ? "text-[var(--color-amber)]" : "text-[var(--color-danger)]",
                )}
              >
                {closed}
              </div>
            )}
            {memoPreview && (
              <div className="text-micro text-[var(--color-text-2)] line-clamp-2 mt-0.5 leading-tight [overflow-wrap:anywhere]">
                {memoPreview}
              </div>
            )}
            <div className="text-micro leading-tight mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
              {/* 시간 칩 — 본체 click 과 동일하게 통합 편집 dialog 진입. 별도 stopPropagation 불필요.
                  data-no-swipe 만 두면 SwipeRow 의 가로 swipe 와 분리. */}
              <button
                type="button"
                data-no-swipe
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(item.id, place.id);
                }}
                // 화면에 보이는 시각으로도 부를 수 있게 (음성 명령)
                aria-label={[item.startTime && `${item.startTime}${item.durationMin ? `–${addMinutes(item.startTime, item.durationMin) ?? `+${item.durationMin}m`}` : ""}`, label, "편집"].filter(Boolean).join(" ")}
                className="pressable shrink-0 -my-0.5 px-1 py-0.5 -mx-1 rounded-[var(--radius-xs)] hover:bg-[var(--color-elevated)] transition-colors"
              >
                {item.startTime ? (
                  <span
                    className={cn(
                      "font-mono tabular-nums font-semibold",
                      timeWarning ? "text-[var(--color-amber)]" : "text-[var(--color-text-2)]",
                    )}
                    title={timeWarning ? "앞 일정보다 이른 시각" : undefined}
                  >
                    {item.startTime}
                    {/* 소요 시간이 있으면 끝나는 시각까지 — "+90m" 보다 바로 읽힘 */}
                    {item.durationMin != null && item.durationMin > 0 && (
                      <span className="text-[var(--color-text-3)] font-normal">
                        –{addMinutes(item.startTime, item.durationMin) ?? `+${item.durationMin}m`}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="font-mono tracking-wider text-[var(--color-text-4)]">
                    + 시간 추가
                  </span>
                )}
              </button>
              {fitTime && onFitTime && (
                <button
                  type="button"
                  data-no-swipe
                  onClick={(e) => {
                    e.stopPropagation();
                    onFitTime(item.id, fitTime);
                  }}
                  aria-label={`${label} ${fitTime} 로 맞추기`}
                  className="pressable tap-target shrink-0 inline-flex items-center gap-1 h-6 px-2 rounded-full border border-[var(--color-line-2)] font-mono tabular-nums font-semibold text-[var(--color-cyan)]"
                >
                  <ArrowRight aria-hidden className="w-3 h-3" />
                  {fitTime}
                </button>
              )}
              {/* 방문 기록 — canCheck 면 인터랙티브, 아니면 read-only 표시.
                  미방문 + 앞날 = 아무것도 안 보임. */}
              {canCheck && (
                <VisitedChip
                  label={label}
                  visited={item.visitedAt != null}
                  onClick={() => onToggleVisited?.(item.id)}
                />
              )}
              {!canCheck && item.visitedAt != null && (
                <VisitedChip label={label} visited readOnly />
              )}
              {item.visitedAt != null && (
                <RatingStars
                  value={item.rating}
                  readOnly={!canCheck}
                  onChange={(r) => onSetRating?.(item.id, r)}
                />
              )}
            </div>
          </div>

          {/* 좁은 화면에선 아이콘을 세로로 — 가로로 셋이면 120px 라 이름 칸이 320px 폭에서 44px 까지 줄었음.
              셋 다 있는 줄(Today 의 링크 달린 곳)은 보통 폰(375px)에서도 이름이 한 단어만 남아서 두 칸씩 두 줄로. */}
          <div
            className={cn(
              "shrink-0 flex items-center gap-2",
              recordMode && hasCoord && safeHttpUrl(place.link)
                ? "max-[399px]:grid max-[399px]:grid-cols-2 max-[399px]:gap-1 max-[399px]:[&>:last-child]:col-start-2 max-[359px]:grid-cols-1 max-[359px]:[&>:last-child]:col-start-1"
                : "max-[359px]:flex-col max-[359px]:gap-1",
            )}
          >
          {/* 저장한 링크(블로그·메뉴·예약) 열기 */}
          {safeHttpUrl(place.link) && (
            <a
              href={safeHttpUrl(place.link)!}
              target="_blank"
              rel="noopener noreferrer"
              data-no-swipe
              onClick={(e) => e.stopPropagation()}
              aria-label={`${label} 링크 열기`}
              className="pressable tap-target shrink-0 w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
                <path
                  d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </a>
          )}

          {/* Today 탭(현장): 길찾기 — Google/Apple 지도 앱으로 넘김. Plan 탭은 행을 compact 하게
              유지하려고 숨김 (지도 카드에서 접근 가능). */}
          {recordMode && <DirectionsMenu place={place} />}

          {/* 우측 지도 아이콘 — 클릭 시 지도에서 해당 장소 포커스.
              좌표 없으면 비활성. data-no-swipe + stopPropagation 으로 swipe·본체 click 과 분리. */}
          {hasCoord && (
            <button
              type="button"
              data-no-swipe
              onClick={(e) => {
                e.stopPropagation();
                onFocusMap(place.id);
              }}
              aria-label={`${label} 지도에서 보기`}
              className="pressable tap-target shrink-0 w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)] hover:bg-[var(--color-elevated)] transition"
            >
              <MapPin aria-hidden className="w-4 h-4" />
            </button>
          )}
          </div>
    </DragShell>
  );
}

// 끌기에 얽힌 껍데기 — dnd-kit 은 끌기 시작·이동·놓기마다 이 훅을 쓰는 곳을 다 다시 그림. 속(children)은 그대로 둠.
function DragShell({
  item,
  place,
  label,
  legKm,
  lit,
  past,
  onRegisterRef,
  onEdit,
  onDelete,
  children,
}: {
  item: RowProps["item"];
  place: RowProps["place"];
  label: string;
  legKm: RowProps["legKm"];
  /** 고른 곳·지금 갈 곳 — 청록 테두리 */
  lit: boolean;
  past: boolean;
  onRegisterRef: RowProps["onRegisterRef"];
  onEdit: RowProps["onEdit"];
  onDelete: RowProps["onDelete"];
  children: React.ReactNode;
}) {
  const droppable = useDroppable({ id: `item-${item.id}` });
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `item-${item.id}`,
  });
  return (
    <li
      ref={(el) => {
        droppable.setNodeRef(el);
        onRegisterRef(place.id, el);
      }}
      data-place-id={place.id}
    >
      {legKm != null && legKm >= 0.01 && <LegConnector km={legKm} />}
      {/* SwipeRow: 좌로 swipe → 우측 trash 아이콘. Place 자체 삭제 (danger confirm).
          후보풀 개념이 없으므로 swipe = destructive delete.
          grip / 메뉴 트리거는 data-no-swipe 로 dnd-kit 드래그·메뉴 탭 제스처와 분리. */}
      <SwipeRow
        className="rounded-[var(--radius-md)]"
        overlap={12}
        actions={
          <button
            type="button"
            onClick={() => onDelete(place.id, label, item.id)}
            aria-label={`${label} 삭제`}
            className="pressable w-full h-full flex items-center justify-center bg-[var(--color-danger)] text-[var(--color-app)] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
              <path
                d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        }
      >
        <div
          ref={setNodeRef}
          // 행 본체 click → 통합 편집 dialog (장소 + DayItem). 우측 지도 아이콘·좌측 grip 은
          // stopPropagation 으로 본체 click 과 분리.
          // 드래그 listeners 는 좌측 grip 에만, touch-action: none 도 grip 에만 →
          // 모바일에서 행 위로 페이지 스크롤이 자연스럽게 동작.
          // hover 강조는 CSS 만으로 처리 (selectedPlaceId 변경 X, 자동 scroll 부작용 없음).
          // 행 전체 탭 = 편집 (터치용). 키보드·스크린리더는 안쪽 시간 칩 버튼("… 편집")으로 —
          // 행에 role=button 을 주면 안에 든 버튼들과 "버튼 안의 버튼" 이 되어 접근성 오류.
          onClick={() => onEdit(item.id, place.id)}
          data-row-label={label}
          className={cn(
            "group flex items-center gap-2 max-[359px]:gap-1.5 pl-1 pr-1 py-2 rounded-[var(--radius-md)] cursor-pointer",
            "bg-[var(--color-app)] border transition-[border-color,box-shadow]",
            lit
              ? "border-[var(--color-cyan)] shadow-[0_0_0_1px_var(--color-cyan)]"
              : "border-[var(--color-line)] hover:border-[var(--color-line-2)]",
            isDragging && "opacity-30",
            droppable.isOver &&
              "border-[var(--color-cyan)] shadow-[0_0_0_1px_var(--color-cyan)]",
            // Today 탭 시각 상태: past 는 흐림, now 는 cyan border (위에서 처리됨).
            // 행 자체 opacity 는 뒤의 SwipeRow 빨간 삭제 패널을 비치게 함 → 내용만 흐림.
            past && "[&>*]:opacity-90",
          )}
        >
          {/* 좌측 grip 핸들 — 드래그 전용. click bubble 막아 본체 dialog 가 열리지 않게.
              data-no-swipe: SwipeRow 의 가로 swipe 와 dnd-kit 드래그 제스처 충돌 방지. */}
          <button
            {...attributes}
            {...listeners}
            type="button"
            data-no-swipe
            aria-label={`${label} 드래그로 이동`}
            onClick={(e) => e.stopPropagation()}
            className="grip-warming tap-target shrink-0 w-6 h-9 flex items-center justify-center rounded-[var(--radius-xs)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)] hover:bg-[var(--color-elevated)] cursor-grab active:cursor-grabbing transition"
            style={{ touchAction: "none" }}
          >
            <GripIcon className="w-3.5 h-3.5" />
          </button>
          {children}
        </div>
      </SwipeRow>
    </li>
  );
}

// 일정 사이 이동 거리 — Wanderlog 처럼 행과 행 사이에 "↓ 850m · 도보 약 13분".
// 직선거리 기반 추정이라 "약" 표기. 2.5km 넘으면 걷지 않는다고 보고 거리만.
function LegConnector({ km }: { km: number }) {
  const walk = walkMinutes(km);
  return (
    <div
      className="flex items-center gap-1.5 pl-[38px] -mt-0.5 mb-1 text-micro text-[var(--color-text-4)] font-mono tabular-nums select-none"
    >
      <span aria-hidden className="w-px h-3 bg-[var(--color-line-2)]" />
      {/* 화면엔 짧게, 스크린리더엔 "이전 장소에서 직선 …" 으로 (div 에 aria-label 은 무효) */}
      <span aria-hidden>
        {formatKm(km)}
        {walk != null && <> · 도보 약 {walk}분</>}
      </span>
      <span className="sr-only">
        이전 장소에서 직선 {formatKm(km)}
        {walk != null && `, 도보 약 ${walk}분`}
      </span>
    </div>
  );
}

// 부모(DayBox)가 useCallback 으로 콜백 안정화하면 같은 item/place/selected 일 때 skip.
export const DayItemRow = memo(DayItemRowImpl);

// 방문 체크 chip — Today 탭에서 한 번 탭으로 visitedAt 토글, Plan 탭에선 read-only 배지.
// data-no-swipe + stopPropagation 로 SwipeRow 가로 swipe 와 본체 click 분리.
function VisitedChip({
  label,
  visited,
  readOnly,
  onClick,
}: {
  label: string;
  visited: boolean;
  readOnly?: boolean;
  onClick?: () => void;
}) {
  // 시각 hierarchy 강화: 16→20px, 미방문 outline 색 cyan-tinted 로 affordance 강화 (회색 outline 으론
  // "여기 누르면 다녀왔다 표시" 신호 너무 약함). visited 면 cyan fill + 흰 체크.
  const tone = visited
    ? "bg-[var(--color-cyan)] text-[var(--color-app)]"
    : "border-2 border-[color-mix(in_oklab,var(--color-cyan)_42%,var(--color-line-2))] text-[var(--color-cyan)]";
  if (readOnly) {
    return (
      <span
        className={cn(
          "shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full",
          tone,
        )}
        aria-label={visited ? "다녀옴" : "미방문"}
      >
        <CheckIcon />
      </span>
    );
  }
  return (
    <button
      type="button"
      data-no-swipe
      onClick={(e) => {
        e.stopPropagation();
        // 위의 '다음 일정' 카드가 다음 곳으로 바뀌며 높이가 달라짐
        holdInPlace(e.currentTarget);
        onClick?.();
      }}
      className={cn(
        "tap-target after:-inset-3! shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full transition-colors",
        tone,
      )}
      aria-label={`${label} 다녀왔어`}
      aria-pressed={visited}
    >
      <CheckIcon />
    </button>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3" aria-hidden>
      <path d="M5 12l5 5L20 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// 5별 rating — readOnly = Plan 탭 회고 표시, 아니면 Today 탭 입력.
// 시각 hierarchy 강화: 12→14px, gap-px→0.5, 미평가 outline 도 amber/40 으로 의도 신호 (회색이면 "비활성"
// 으로 오인). visited 인 row 만 노출되니 amber tint 로 "여기 점수 매김" affordance.
function RatingStars({
  value,
  readOnly,
  onChange,
}: {
  value: number | null;
  readOnly?: boolean;
  onChange?: (r: number | null) => void;
}) {
  // 누르는 별은 한 줄을 다 써서 크게 — 26px 이라 걸으면서 누르면 옆 별이 눌렸음
  const stars = [1, 2, 3, 4, 5];
  return (
    <span
      role="group"
      className={cn("inline-flex items-center", readOnly ? "shrink-0 gap-0.5" : "basis-full max-w-[160px] -my-1 -ml-1.5")}
      aria-label={value != null ? `별점 ${value} / 5` : "별점 없음"}
    >
      {stars.map((n) => {
        const filled = value != null && n <= value;
        if (readOnly) {
          return (
            <Star key={n} filled={filled} />
          );
        }
        return (
          <button
            key={n}
            type="button"
            data-no-swipe
            onClick={(e) => {
              e.stopPropagation();
              // 같은 별을 다시 누르면 별점 지우기
              onChange?.(value === n ? null : n);
            }}
            className="pressable flex-1 min-w-0 h-10 inline-flex items-center justify-center"
            aria-label={value === n ? `${n} 점 (다시 누르면 지우기)` : `${n} 점`}
          >
            <Star filled={filled} big />
          </button>
        );
      })}
    </span>
  );
}

function Star({ filled, big }: { filled: boolean; big?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn(
        big ? "w-5 h-5" : "w-3.5 h-3.5",
        filled
          ? "text-[var(--color-amber)] fill-current"
          : "text-[color-mix(in_oklab,var(--color-amber)_42%,var(--color-text-4))]",
      )}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden
    >
      <path d="M12 2l2.9 6.9L22 10l-5.5 4.8L18 22l-6-3.6L6 22l1.5-7.2L2 10l7.1-1.1z" strokeLinejoin="round" />
    </svg>
  );
}

export function DragPreview({
  src,
  placeById,
  itemIndex,
}: {
  src: DragSource;
  placeById: Map<number, TripDetail["places"][number]>;
  itemIndex: Map<
    number,
    { dayId: number; orderIndex: number; placeId: number }
  >;
}) {
  const placeId = itemIndex.get(src.itemId)?.placeId;
  const place = placeId ? placeById.get(placeId) : null;
  if (!place) return null;
  return (
    <div
      className="rounded-[var(--radius-md)] bg-[var(--color-elevated)] border border-[var(--color-cyan)] px-3 py-2 text-body-s font-medium"
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      {placeLabel(place)}
    </div>
  );
}
