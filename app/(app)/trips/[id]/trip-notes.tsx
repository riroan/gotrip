"use client";

// 여행 메모 — 와이파이 비번·비상 연락처·대사관 번호처럼 여행 내내 꺼내 보는 것.
// 헤더에 첫 줄만, 탭하면 펼쳐서 읽기/편집. 링크·전화번호는 iOS 가 자동 인식하도록 텍스트 그대로.
import { StickyNote } from "lucide-react";
import { useState } from "react";
import { useUpdateTripNotes } from "@/lib/hooks/use-trip-data";
import { cn } from "@/lib/utils";
import { useToast } from "@/lib/toast";

// "와이파이: abc / 1234" → "abc / 1234" (값만). 콜론이 URL(https://) 의 일부면 줄 전체.
export function isPhone(v: string): boolean {
  if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(v)) return false; // 날짜
  return /^\+?[\d\s()-]{7,20}$/.test(v) && (v.match(/\d/g)?.length ?? 0) >= 7;
}

export function copyValueOf(line: string): string {
  const t = line.trim();
  const m = /^([^:：]{1,20})[:：]\s*(.+)$/.exec(t);
  if (!m || /^[a-z]+$/i.test(m[1]) && m[2].startsWith("//")) return t;
  return m[2].trim();
}

// 빈 메모에서 한 번에 채우는 틀 — "이름: 값" 형식이라 줄마다 값만 복사·전화가 됨
const TEMPLATES: { label: string; text: string }[] = [
  {
    label: "기본",
    text: ["와이파이: ", "숙소 연락처: ", "비상 연락처: ", "영사콜센터: +82-2-3210-0404"].join("\n"),
  },
  {
    label: "한 달 살기",
    text: [
      "숙소 주소: ",
      "현관·도어락: ",
      "와이파이: ",
      "집주인 연락처: ",
      "체크아웃 방법: ",
      "쓰레기 — 타는 쓰레기: ",
      "쓰레기 — 안 타는 쓰레기: ",
      "쓰레기 — 캔·병·페트: ",
      "매주 — 빨래: ",
      "매주 — 장보기: ",
      "가까운 역: ",
      "동네 슈퍼·드럭스토어: ",
      "빨래방: ",
      "가까운 병원: ",
      "영사콜센터: +82-2-3210-0404",
    ].join("\n"),
  },
];

// 한 달 살기 틀의 쓰레기 줄은 나라마다 — 일본은 요일별 분류, 대만은 쓰레기차 시간, 동남아는 대개 건물 수거
export function longStayTemplate(timezone?: string): string {
  const base = TEMPLATES[1].text.split("\n");
  const garbageIdx = base.findIndex((l) => l.startsWith("쓰레기 — "));
  const withoutGarbage = base.filter((l) => !l.startsWith("쓰레기 — "));
  const local =
    timezone === "Asia/Taipei"
      ? ["쓰레기차 — 시간·장소: ", "쓰레기 — 재활용: "]
      : timezone === "Asia/Bangkok" || timezone === "Asia/Ho_Chi_Minh"
        ? ["쓰레기 버리는 곳: ", "그랩 집 주소(영문): ", "생수 배달·정수기: "]
        : base.filter((l) => l.startsWith("쓰레기 — "));
  withoutGarbage.splice(garbageIdx, 0, ...local);
  return withoutGarbage.join("\n");
}

export function TripNotes({
  tripId,
  notes,
  longStay = false,
  timezone,
}: {
  tripId: number;
  notes: string | null;
  longStay?: boolean;
  timezone?: string;
}) {
  const mut = useUpdateTripNotes(tripId);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  // 접힌 줄엔 값이 있는 첫 줄 — 메모 틀의 빈 '숙소 주소:' 같은 칸이 대표로 보이던 것
  const lines = (notes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const isBlankSlot = (l: string) => /^[^:：]{1,24}[:：]\s*$/.test(l);
  const blankSlots = lines.filter(isBlankSlot).length;
  const filled = lines.filter((l) => !isBlankSlot(l));
  // 틀만 넣고 거의 안 채웠으면(영사콜센터 한 줄 정도) 채우라는 안내가 더 쓸모 있음
  const firstLine =
    blankSlots > 0 && filled.length <= 1 ? `여행 메모 · 빈 칸 ${blankSlots}개 채우기` : filled[0];

  const { show } = useToast();
  async function copyLine(line: string) {
    const value = copyValueOf(line);
    try {
      await navigator.clipboard.writeText(value);
      show({ variant: "success", title: "복사했어", description: value });
    } catch {
      show({ variant: "error", title: "복사 실패" });
    }
  }

  // 편집 중 초안을 이 기기에 보관 — 와이파이 비번·주소를 길게 쓰다 iOS 가 앱을 정리해도 안 날아가게
  const draftKey = `gotrip:notes-draft:${tripId}`;
  function editDraft(v: string) {
    setDraft(v);
    try {
      localStorage.setItem(draftKey, v);
    } catch {
      /* 저장 공간 없음·사생활 보호 모드 */
    }
  }
  function dropDraft() {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      /* noop */
    }
  }
  function startEdit() {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(draftKey);
    } catch {
      /* noop */
    }
    if (saved != null && saved !== (notes ?? "")) {
      setDraft(saved);
      show({ variant: "info", title: "저장 안 한 메모를 되살렸어", description: "필요 없으면 취소를 눌러" });
    } else if (!notes && longStay) {
      // 한 달 살기 — 빈 메모면 틀부터 (쓰레기 요일·도어락 줄을 채우면 Today 가 그날 알려 줌)
      setDraft(longStayTemplate(timezone));
    } else {
      setDraft(notes ?? "");
    }
    setEditing(true);
    setOpen(true);
  }
  function save() {
    const next = draft.trim() || null;
    if (next !== (notes ?? null)) mut.mutate(next);
    dropDraft();
    setEditing(false);
  }
  function cancel() {
    dropDraft();
    setEditing(false);
  }

  if (!notes && !editing) {
    return (
      <button
        type="button"
        onClick={startEdit}
        className="pressable tap-target tap-text mt-2 text-micro text-[var(--color-text-4)] hover:text-[var(--color-text-2)]"
      >
        {longStay ? "+ 한 달 살기 메모 (도어락·쓰레기 요일 — 채우면 Today 가 알려 줘)" : "+ 여행 메모 (와이파이·비상 연락처 등)"}
      </button>
    );
  }

  return (
    <div className="mt-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)]">
      {!editing && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="pressable w-full min-h-11 flex items-center gap-2 px-3 py-2 text-left"
        >
          <StickyNote aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-amber)]" />
          <span className={cn("flex-1 min-w-0 text-caption", !open && "truncate")}>
            {open ? "여행 메모" : firstLine}
          </span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className={cn("w-3.5 h-3.5 shrink-0 text-[var(--color-text-3)] transition-transform", open && "rotate-180")}
            aria-hidden
          >
            <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {open && !editing && (
        <div className="px-3 pb-2.5">
          {/* 줄마다 복사 버튼 — "와이파이: gotrip-5G / 1234" 처럼 "이름: 값" 이면 값만 복사 */}
          <ul className="flex flex-col">
            {(notes ?? "").split("\n").map((line, i) =>
              line.trim() ? (
                <li key={i} className="flex items-start gap-2 py-0.5">
                  <span className="flex-1 min-w-0 whitespace-pre-wrap break-words text-body-s select-text">{line}</span>
                  {isPhone(copyValueOf(line)) && (
                    <a
                      href={`tel:${copyValueOf(line).replace(/[^\d+]/g, "")}`}
                      className="pressable tap-target shrink-0 px-1.5 text-micro text-[var(--color-cyan)]"
                    >
                      전화
                    </a>
                  )}
                  {/* 빈 칸('와이파이: ')은 복사할 값이 없음 */}
                  {!isBlankSlot(line.trim()) && (
                    <button
                      type="button"
                      onClick={() => copyLine(line)}
                      aria-label={`"${line.trim()}" 복사`}
                      className="pressable tap-target shrink-0 px-1.5 text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
                    >
                      복사
                    </button>
                  )}
                </li>
              ) : (
                <li key={i} aria-hidden className="h-2" />
              ),
            )}
          </ul>
          <button
            type="button"
            onClick={startEdit}
            aria-label="여행 메모 편집"
            className="pressable tap-target mt-2 text-micro text-[var(--color-cyan)]"
          >
            편집
          </button>
        </div>
      )}
      {editing && (
        <div className="p-2.5">
          <textarea
            value={draft}
            onChange={(e) => editDraft(e.target.value)}
            rows={Math.min(14, Math.max(4, draft.split("\n").length))}
            maxLength={5000}
            autoFocus
            aria-label="여행 메모"
            placeholder={"와이파이: …\n숙소 연락처: …\n대사관: …"}
            className="w-full rounded-[var(--radius-sm)] bg-[var(--color-app)] border border-[var(--color-line)] px-2.5 py-2 text-body-s outline-none focus:border-[var(--color-cyan)] resize-none"
          />
          {/* 이 형식의 줄은 Today 탭이 읽어서 알려 줌 (lib/weekday-notes, today-cards) */}
          <details className="mt-1 text-micro text-[var(--color-text-3)]">
            <summary className="cursor-pointer select-none py-1">Today 에서 알려 주는 줄</summary>
            <ul className="pl-1 pb-1 space-y-0.5 leading-relaxed">
              <li><b className="text-[var(--color-text-2)]">쓰레기 — 타는 쓰레기: 월·목</b> → 전날 저녁·당일 아침 (월 2회면 &lsquo;첫째·셋째 수&rsquo;)</li>
              <li><b className="text-[var(--color-text-2)]">매주 — 빨래: 수·일</b> → 그 요일 &lsquo;오늘 할 일&rsquo;</li>
              <li><b className="text-[var(--color-text-2)]">현관·도어락: 1234#</b> → 체크인 날 숙소 카드 (와이파이: 줄도 같이)</li>
              <li><b className="text-[var(--color-text-2)]">체크아웃 방법: 열쇠는 우편함</b> → 체크아웃 전날·당일</li>
            </ul>
          </details>
          <div className="mt-1.5 flex items-center justify-end gap-2">
            {!draft.trim() && (
              <div className="mr-auto flex items-center gap-1.5" role="group" aria-label="메모 틀">
                <span className="text-micro text-[var(--color-text-3)]">틀:</span>
                {TEMPLATES.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => editDraft(t.label === "한 달 살기" ? longStayTemplate(timezone) : t.text)}
                    className="pressable tap-target px-2.5 h-8 rounded-full border border-[var(--color-line-2)] text-caption text-[var(--color-text-2)]"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={cancel}
              className="pressable tap-target px-2.5 h-8 text-caption text-[var(--color-text-3)]"
            >
              취소
            </button>
            <button
              type="button"
              onClick={save}
              className="pressable tap-target px-3 h-8 rounded-[var(--radius-sm)] bg-[var(--color-cyan)] text-[var(--color-app)] text-caption font-semibold"
            >
              저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
