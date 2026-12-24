"use client";

// 여행 메모 — 와이파이 비번·비상 연락처·대사관 번호처럼 여행 내내 꺼내 보는 것.
// 헤더에 첫 줄만, 탭하면 펼쳐서 읽기/편집. 링크·전화번호는 iOS 가 자동 인식하도록 텍스트 그대로.
import { StickyNote } from "lucide-react";
import { useRef, useState } from "react";
import { isOsaka } from "@/lib/garbage";
import { useUpdateTripNotes } from "@/lib/hooks/use-trip-data";
import { cn } from "@/lib/utils";
import { chipClass } from "@/components/ui";
import { weekdaysIn } from "@/lib/weekday-notes";
import { mergeNotes } from "@/lib/merge-notes";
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

/** 그 줄의 전화번호 — "집주인: 090-…" 처럼 값 전체이거나, 글 사이에 끊어 적은 번호 */
export function phoneIn(line: string): string | null {
  const v = copyValueOf(line);
  if (isPhone(v)) return v;
  return /(?:\+\d{1,3}[ -]?\d{1,4}|(?<![\d-])0\d{1,3})[ -]\d{2,4}[ -]\d{3,4}(?![\d-])/.exec(line)?.[0] ?? null;
}

/** 글 속 주소(https://…)는 눌러서 열리게 */
function Linked({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>"가-힣ㄱ-ㅎ]*[^\s<>"가-힣ㄱ-ㅎ).,;:!?\]」』、。])/).map((t, i) =>
    i % 2 === 1 ? (
      <a key={i} href={t} target="_blank" rel="noopener noreferrer" className="text-[var(--color-cyan)] underline underline-offset-2 break-all">
        {t}
      </a>
    ) : (
      t
    ),
  );
}

const isBlankSlot = (l: string) => /^[^:：]{1,24}[:：]\s*$/.test(l.trim());

/** 빈 칸 줄 하나만 채운 메모. 그사이 다른 기기에서 그 줄이 바뀌었으면 null (남이 쓴 걸 덮지 않게) */
export function fillSlot(notes: string, slot: string, value: string): string | null {
  const v = value.replace(/\s+/g, " ").trim();
  const lines = notes.split("\n");
  const i = lines.findIndex((l) => l.trim() === slot.trim());
  if (!v || i < 0 || !isBlankSlot(lines[i])) return null;
  lines[i] = `${lines[i].trimEnd()} ${v}`;
  return lines.join("\n");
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
      "막차: ",
      "동네 슈퍼·드럭스토어: ",
      "빨래방: ",
      "가까운 병원: ",
      "영사콜센터: +82-2-3210-0404",
    ].join("\n"),
  },
];

// 한 달 살기 틀의 쓰레기 줄은 나라마다 — 일본은 요일별 분류, 대만은 쓰레기차 시간, 동남아는 대개 건물 수거
export function longStayTemplate(timezone?: string, city?: string | null): string {
  const base = TEMPLATES[1].text.split("\n");
  const garbageIdx = base.findIndex((l) => l.startsWith("쓰레기 — "));
  const withoutGarbage = base.filter((l) => !l.startsWith("쓰레기 — "));
  const local =
    timezone === "Asia/Taipei"
      ? ["쓰레기차 — 시간·장소: ", "쓰레기 — 재활용: "]
      : timezone === "Asia/Bangkok" || timezone === "Asia/Ho_Chi_Minh"
        ? ["쓰레기 버리는 곳: ", "그랩 집 주소(영문): ", "생수 배달·정수기: "]
        : isOsaka(city)
          ? ["쓰레기 — 보통 쓰레기: ", "쓰레기 — 캔·병·페트: ", "쓰레기 — 플라스틱: ", "쓰레기 — 종이·옷: "]
          : base.filter((l) => l.startsWith("쓰레기 — "));
  withoutGarbage.splice(garbageIdx, 0, ...local);
  return withoutGarbage.join("\n");
}

/** 틀에는 있는데 메모에 없는 줄 — 이름(콜론 앞)으로 견줌 */
export function missingSlots(draft: string, template: string): string[] {
  const name = (l: string) => l.split(/[:：]/)[0].replace(/\s+/g, "");
  const have = new Set(draft.split("\n").map(name));
  return template.split("\n").filter((l) => isBlankSlot(l) && !have.has(name(l)));
}

export function TripNotes({
  tripId,
  notes,
  longStay = false,
  timezone,
  city,
}: {
  tripId: number;
  notes: string | null;
  longStay?: boolean;
  timezone?: string;
  city?: string | null;
}) {
  const mut = useUpdateTripNotes(tripId);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [slot, setSlot] = useState<string | null>(null);
  // 접힌 줄엔 값이 있는 첫 줄 — 메모 틀의 빈 '숙소 주소:' 같은 칸이 대표로 보이던 것
  const lines = (notes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const blankSlots = lines.filter(isBlankSlot).length;
  const filled = lines.filter((l) => !isBlankSlot(l));
  // 틀만 넣고 거의 안 채웠으면(영사콜센터 한 줄 정도) 채우라는 안내가 더 쓸모 있음
  const firstLine =
    blankSlots > 0 && filled.length <= 1 ? `여행 메모 · 빈 칸 ${blankSlots}개 채우기` : filled[0];

  const areaRef = useRef<HTMLTextAreaElement>(null);
  const missing = editing && longStay && draft.trim() ? missingSlots(draft, longStayTemplate(timezone, city)) : [];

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
  // 초안과 함께 고치기 시작할 때의 메모도 — 그 뒤 와이파이 칸을 채웠거나 다른 기기에서 고쳤으면 합치게
  const draftKey = `gotrip:notes-draft:${tripId}`;
  const baseKey = `gotrip:notes-base:${tripId}`;
  const [base, setBase] = useState("");
  function editDraft(v: string) {
    setDraft(v);
    try {
      localStorage.setItem(draftKey, v);
      localStorage.setItem(baseKey, base);
    } catch {
      /* 저장 공간 없음·사생활 보호 모드 */
    }
  }
  function dropDraft() {
    try {
      localStorage.removeItem(draftKey);
      localStorage.removeItem(baseKey);
    } catch {
      /* noop */
    }
  }
  function startEdit() {
    const cur = notes ?? "";
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(draftKey);
      const from = localStorage.getItem(baseKey);
      if (saved != null && from != null) saved = mergeNotes(from, saved, cur);
    } catch {
      /* noop */
    }
    setBase(cur);
    if (saved != null && saved !== cur) {
      setDraft(saved);
      show({ variant: "info", title: "저장 안 한 메모를 되살렸어", description: "필요 없으면 취소를 눌러" });
    } else if (!notes && longStay) {
      // 한 달 살기 — 빈 메모면 틀부터 (쓰레기 요일·도어락 줄을 채우면 Today 가 그날 알려 줌)
      setDraft(longStayTemplate(timezone, city));
    } else {
      setDraft(notes ?? "");
    }
    setEditing(true);
    setOpen(true);
  }
  function save() {
    const cur = notes ?? "";
    const merged = mergeNotes(base, draft, cur);
    const next = merged.trim() || null;
    if (next !== (notes ?? null)) mut.mutate(next);
    if (merged !== draft) show({ variant: "info", title: "그사이 바뀐 줄도 합쳤어", description: "메모를 한 번 확인해 줘" });
    dropDraft();
    setEditing(false);
  }
  function saveSlot(line: string, value: string) {
    if (!value.trim()) return setSlot(null);
    const next = fillSlot(notes ?? "", line, value);
    if (next == null) show({ variant: "info", title: "그사이 이 칸이 바뀌었어", description: "지금 내용을 확인해 줘" });
    else mut.mutate(next);
    setSlot(null);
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
        {longStay ? "+ 한 달 살기 메모 — 도어락·쓰레기 요일" : "+ 여행 메모 (와이파이·비상 연락처 등)"}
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
              isBlankSlot(line) ? (
                <li key={i} className="py-0.5">
                  {slot === line.trim() ? (
                    <SlotForm slot={slot} onSave={(v) => saveSlot(line.trim(), v)} onCancel={() => setSlot(null)} />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSlot(line.trim())}
                      className="pressable w-full min-h-9 flex items-center gap-2 text-left text-body-s text-[var(--color-text-3)]"
                    >
                      <span className="flex-1 min-w-0">{line.trim().replace(/[:：]$/, "")}</span>
                      <span className="shrink-0 px-1.5 text-micro text-[var(--color-cyan)]">채우기</span>
                    </button>
                  )}
                </li>
              ) : line.trim() ? (
                <li key={i} className="flex items-start gap-2 py-0.5">
                  <span className="flex-1 min-w-0 whitespace-pre-wrap break-words text-body-s select-text"><Linked text={line} /></span>
                  {phoneIn(line) && (
                    <a
                      href={`tel:${phoneIn(line)!.replace(/[^\d+]/g, "")}`}
                      className="pressable tap-target shrink-0 px-1.5 text-micro text-[var(--color-cyan)]"
                    >
                      전화
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => copyLine(line)}
                    aria-label={`"${line.trim()}" 복사`}
                    className="pressable tap-target shrink-0 px-1.5 text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
                  >
                    복사
                  </button>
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
            ref={areaRef}
            value={draft}
            onChange={(e) => editDraft(e.target.value)}
            rows={Math.min(14, Math.max(4, draft.split("\n").length))}
            maxLength={5000}
            autoFocus
            aria-label="여행 메모"
            placeholder={"와이파이: …\n숙소 연락처: …\n대사관: …"}
            className="w-full rounded-[var(--radius-sm)] bg-[var(--color-app)] border border-[var(--color-line)] px-2.5 py-2 text-body-s outline-none focus:border-[var(--color-cyan)] resize-none"
          />
          {missing.length > 0 && (
            <div role="group" aria-label="빠진 칸 추가" className="-mx-2.5 mt-1.5 px-2.5 flex gap-1.5 overflow-x-auto scrollbar-hidden">
              {missing.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => {
                    const next = `${draft.trimEnd()}\n${l}`;
                    editDraft(next);
                    // 새 줄 끝에 커서 — 바로 이어 적게
                    requestAnimationFrame(() => {
                      const el = areaRef.current;
                      el?.focus();
                      el?.setSelectionRange(next.length, next.length);
                    });
                  }}
                  className="pressable shrink-0 h-9 px-3 rounded-full border border-dashed border-[var(--color-line-2)] text-caption text-[var(--color-text-2)] whitespace-nowrap"
                >
                  + {l.replace(/[:：]\s*$/, "")}
                </button>
              ))}
            </div>
          )}
          {/* 이 형식의 줄은 Today 탭이 읽어서 알려 줌 (lib/weekday-notes, today-cards) */}
          <details className="mt-1 text-micro text-[var(--color-text-3)]">
            <summary className="cursor-pointer select-none py-1">Today 에서 알려 주는 줄</summary>
            <ul className="pl-1 pb-1 space-y-0.5 leading-relaxed">
              <li><b className="text-[var(--color-text-2)]">쓰레기 — 타는 쓰레기: 월·목</b> → 전날 저녁·당일 아침 (월 2회면 &lsquo;첫째·셋째 수&rsquo;)</li>
              <li><b className="text-[var(--color-text-2)]">매주 — 빨래: 수·일</b> → 그 요일 &lsquo;오늘 할 일&rsquo;</li>
              <li><b className="text-[var(--color-text-2)]">현관·도어락: 1234#</b> → 체크인 날 숙소 카드 (와이파이: 줄도 같이)</li>
              <li><b className="text-[var(--color-text-2)]">막차: 평일 0:05 / 주말 23:48</b> → 저녁에 몇 분 남았는지 (숙소로 가는 역 기준)</li>
              <li><b className="text-[var(--color-text-2)]">체크아웃 방법: 열쇠는 우편함</b> → 체크아웃 전날·당일</li>
            </ul>
          </details>
          <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 whitespace-nowrap">
            {!draft.trim() && (
              <div className="mr-auto flex items-center gap-1.5" role="group" aria-label="메모 틀">
                <span className="text-micro text-[var(--color-text-3)]">틀:</span>
                {TEMPLATES.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => editDraft(t.label === "한 달 살기" ? longStayTemplate(timezone, city) : t.text)}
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

// 빈 칸 하나 — 긴 메모 전체를 열지 않고 그 줄만. 요일로 돌아가는 줄(쓰레기·매주)은 요일을 눌러서.
function SlotForm({ slot, onSave, onCancel }: { slot: string; onSave: (value: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState("");
  const name = slot.replace(/[:：]$/, "");
  const byDay = /^(쓰레기|매주)\s*—/.test(name);
  const days = weekdaysIn(value);
  // 안 타는 쓰레기는 월 2회인 동네가 많음 — "첫째·셋째 수"
  const nth = (value.match(/[첫둘셋넷]째/g) ?? []).join("·");
  const write = (n: string, list: number[]) =>
    setValue([n, [1, 2, 3, 4, 5, 6, 0].filter((x) => list.includes(x)).map((x) => "일월화수목금토"[x]).join("·")].filter(Boolean).join(" "));
  const toggle = (d: number) => write(nth, days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value);
      }}
      className="py-1"
    >
      <label className="block text-caption text-[var(--color-text-2)]">
        {name}
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onCancel())}
          autoFocus={!byDay}
          enterKeyHint="done"
          maxLength={300}
          placeholder={byDay ? "요일을 누르거나 적기 (첫째·셋째 수)" : name === "막차" ? "평일 0:05 / 주말 23:48" : undefined}
          className="mt-1 w-full h-11 px-3 rounded-[var(--radius-sm)] bg-[var(--color-app)] border border-[var(--color-line)] text-body text-[var(--color-text)] outline-none focus:border-[var(--color-cyan)]"
        />
      </label>
      {byDay && (
        <div className="mt-1.5 grid grid-cols-7 gap-1" role="group" aria-label="요일">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days.includes(d)}
              onClick={() => toggle(d)}
              className={cn(
                "pressable h-11 rounded-[var(--radius-sm)] border text-body-s",
                days.includes(d)
                  ? "border-[var(--color-cyan)] text-[var(--color-cyan)] font-semibold"
                  : "border-[var(--color-line-2)] text-[var(--color-text-2)]",
              )}
            >
              {"일월화수목금토"[d]}
            </button>
          ))}
        </div>
      )}
      {name.startsWith("쓰레기") && (
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="몇째 주">
          {["", "첫째·셋째", "둘째·넷째"].map((n) => (
            <button key={n} type="button" aria-pressed={nth === n} onClick={() => write(n, days)} className={chipClass(nth === n)}>
              {n || "매주"}
            </button>
          ))}
        </div>
      )}
      <div className="mt-1.5 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="pressable h-10 px-3 text-caption text-[var(--color-text-3)]">
          취소
        </button>
        <button
          type="submit"
          disabled={!value.trim() || (byDay && nth !== "" && days.length === 0)}
          className="pressable h-10 px-4 rounded-[var(--radius-sm)] bg-[var(--color-cyan)] text-[var(--color-app)] text-caption font-semibold disabled:opacity-40"
        >
          저장
        </button>
      </div>
    </form>
  );
}
