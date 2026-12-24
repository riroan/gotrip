"use client";

import { bringHomeRule, packRule } from "@/lib/pack-rules";
import { ChevronRight, ListChecks, MessageCircleQuestion, Pencil, Plus, ShoppingBasket } from "lucide-react";
import { useToast } from "@/lib/toast";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { listNames } from "@/lib/list-names";
import { revealWhenReady } from "@/lib/reveal";
import {
  useUpdateChecklist, useImportChecklist, useCreateChecklist, useDeleteChecklistWithUndo,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { EmptyState, SwipeRow } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ChecklistDialog } from "./checklist-dialog";
import { haptic } from "@/lib/haptic";
import { askFor, buyWord, shopOf, SHOPS, type BuyWord } from "@/lib/buy-words";
import { planQuickAdd, splitQuickAdd } from "@/lib/checklist-import";
import { speak, useCanSpeak } from "@/lib/speak";
import { AddressScreen } from "./show-address";
import { suggestedBuyList, suggestedChecklistGroups, type SuggestGroup } from "@/lib/checklist-suggest";
import { useShareText } from "@/lib/hooks/use-share-text";

type ChecklistItem = TripDetail["checklists"][number];

const BUY = "buy";

type Mode = { kind: "create" } | { kind: "edit"; item: ChecklistItem };

export function ChecklistTab({
  tripId,
  items: allItems,
  timezone = "Asia/Seoul",
  days = 1,
  months = [],
  traveling = false,
  over = false,
  onRecordExpense,
  focus,
}: {
  tripId: number;
  items: ChecklistItem[];
  timezone?: string;
  days?: number;
  /** 여행이 걸친 달 (1–12) — 계절 준비물 추천 */
  months?: number[];
  /** 여행 중이면 '살 것' 목록부터 — 짐은 이미 쌌고 현지에선 장보기·기념품 메모를 봄 */
  traveling?: boolean;
  /** 끝난 여행 — 추천을 빼고 적어 둔 것만 */
  over?: boolean;
  /** '살 것'을 체크하면 토스트의 "경비 기록" → 경비 탭(메모 채움) */
  onRecordExpense?: (memo: string) => void;
  /** 찾기에서 고른 항목 — 그 목록(준비물·살 것)으로 바꾸고 그 줄로 */
  focus?: { id: number; key: number } | null;
}) {
  const { show } = useToast();
  const bought = useRef<{ at: number; texts: string[] }>({ at: 0, texts: [] });
  const suggestions = over ? [] : suggestedChecklistGroups(timezone, days, months);
  const buySuggestions = over ? [] : [{ label: "", items: suggestedBuyList(timezone, months) }];
  // 목록 두 개: 출발 전 챙길 것(준비물) / 현지에서 살 것 — 한 달 살기면 장보기·드럭스토어·기념품 메모가 많음.
  // 구분은 checklist.category 로 ("buy" = 살 것, 그 외 = 준비물).
  // 고르기 전엔 여행 중인지를 따라감 — 출발 전 저장본으로 열리면 날짜가 바로 뒤에 바뀜 (use-trip-local-date)
  const [picked, setList] = useState<"pack" | "buy" | null>(null);
  const list = picked ?? (traveling ? "buy" : "pack");
  const items = useMemo(
    () => allItems.filter((c) => (list === "buy" ? c.category === BUY : c.category !== BUY)),
    [allItems, list],
  );
  const buyCount = allItems.filter((c) => c.category === BUY && !c.done).length;
  const showBought = (texts: string[]) =>
    show({
      slot: "bought",
      variant: "success",
      title: texts.length === 1 ? `'${texts[0]}' 샀어` : `${texts.length}개 샀어`,
      description: texts.length === 1 ? undefined : listNames(texts, 4),
      action: { label: "경비 기록", onClick: () => onRecordExpense?.(listNames(texts, 4).slice(0, 200)) },
    });
  const listName = list === "buy" ? "살 것" : "준비물";
  const segment = (
    <div className="px-5 pt-3 md:max-w-3xl md:mx-auto md:w-full">
      <div role="tablist" aria-label="목록" className="grid grid-cols-2 gap-1 p-1 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
        {(
          [
            ["pack", "준비물"],
            ["buy", buyCount > 0 ? `살 것 ${buyCount}` : "살 것"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={list === v}
            onClick={() => setList(v)}
            className={cn(
              "pressable h-10 rounded-[var(--radius-sm)] text-body-s font-semibold transition-colors",
              list === v ? "bg-[var(--color-elevated)] text-[var(--color-text)]" : "text-[var(--color-text-3)]",
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
  const [mode, setMode] = useState<Mode | null>(null);
  // 살 것 — 일본어 이름을 점원에게 크게 보여주기
  const [asking, setAsking] = useState<BuyWord | null>(null);
  const canSpeak = useCanSpeak();
  const ask = asking && askFor(asking);
  const word = (text: string) => (list === "buy" && timezone === "Asia/Tokyo" ? buyWord(text) : null);
  const updateMut = useUpdateChecklist(tripId);
  const importMut = useImportChecklist(tripId);
  const deleteWithUndo = useDeleteChecklistWithUndo(tripId);

  const total = items.length;
  const done = useMemo(() => items.filter((c) => c.done).length, [items]);
  const ratio = total === 0 ? 0 : done / total;
  const openItems = useMemo(() => items.filter((c) => !c.done), [items]);
  const doneItems = useMemo(() => items.filter((c) => c.done), [items]);
  // 다 산 게 많이 쌓이면 접어 둠 (한 달 장보기)
  const [showDoneRaw, setShowDone] = useState<boolean | null>(null);
  const showDone = showDoneRaw ?? doneItems.length <= 6;
  // 살 것은 가게별로 — 드럭스토어에 들어가서 슈퍼 물건 사이를 훑지 않게. 몇 개 안 되거나 한 종류면 그대로.
  const groups = useMemo(() => {
    const by = SHOPS.map((s) => ({ label: s.label, items: list === "buy" ? openItems.filter((c) => shopOf(c.text) === s.id) : [] })).filter((g) => g.items.length > 0);
    return by.length >= 2 && openItems.length >= 4 ? by : [{ label: null, items: openItems }];
  }, [openItems, list]);
  const [keepTyping, setKeepTyping] = useState(false);
  const shareText = useShareText();
  const [seenFocus, setSeenFocus] = useState<number | null>(null);
  if (focus && focus.key !== seenFocus) {
    setSeenFocus(focus.key);
    const c = allItems.find((x) => x.id === focus.id);
    if (c) setList(c.category === BUY ? "buy" : "pack");
    if (c?.done) setShowDone(true);
  }
  const focusKey = focus?.key;
  useEffect(() => {
    if (focus) return revealWhenReady(`[data-find="check-${focus.id}"]`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  // 같이 가는 사람에게 "아직 안 챙긴 것" 위주로 공유 (카카오톡 등)
  function shareList() {
    const lines = [`${listName} ${done}/${total}`, ...openItems.map((c) => `☐ ${c.text}`)];
    if (doneItems.length > 0) lines.push("", ...doneItems.map((c) => `✓ ${c.text}`));
    void shareText({ title: listName, text: lines.join("\n"), copied: `${listName} 목록을 복사했어` });
  }

  if (total === 0) {
    return (
      <>
        {segment}
        <EmptyState
          aboveTabBar
          compact
          icon={
            list === "buy" ? (
              <ShoppingBasket aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />
            ) : (
              <ListChecks aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />
            )
          }
          title={list === "buy" ? "현지에서 살 것을 적어 둬" : traveling ? "챙길 것을 적어 둬" : "출발 전 체크리스트를 시작해"}
          description={
            list === "buy"
              ? "드럭스토어·장보기·기념품 — 가게에서 보며 체크."
              : traveling
                ? "귀국 짐·다음 이동 준비물 등 — 여행 중에도 쓰기 좋아."
                : "여권, 환전, 짐 등 떠오르는 것부터."
          }
          action={
            <div className="flex flex-col items-center gap-2 w-full max-w-xs">
              {/* 빈 상태에서도 목록과 같은 빠른 추가 — 첫 항목부터 Enter 로 연달아 */}
              <div className="w-full">
                <QuickAdd tripId={tripId} items={items} category={list === "buy" ? BUY : null} onAdded={() => setKeepTyping(true)} />
                <CommonItems tripId={tripId} items={items} suggestions={list === "buy" ? buySuggestions : suggestions} category={list === "buy" ? BUY : null} />
              </div>
              {list === "pack" && (
              <button
                type="button"
                onClick={() => importMut.mutate()}
                disabled={importMut.isPending}
                className="pressable tap-target text-caption text-[var(--color-cyan)] underline-offset-4 hover:underline disabled:opacity-50"
              >
                {importMut.isPending ? "가져오는 중…" : "지난 여행에서 가져오기"}
              </button>
              )}
            </div>
          }
        />
        <ChecklistDialog
          tripId={tripId}
          open={mode != null}
          onOpenChange={(v) => !v && setMode(null)}
          mode={mode ?? { kind: "create" }}
          category={list === "buy" ? BUY : null}
        />
      </>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      {segment}
      <div className="px-5 pt-3 pb-3 border-b border-[var(--color-line)] flex flex-col gap-2 md:max-w-3xl md:mx-auto md:w-full">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 whitespace-nowrap text-micro font-mono tracking-wider uppercase text-[var(--color-text)]">
            {done} / {total} 완료
            {done === total && (
              <CheckIcon className="w-3.5 h-3.5 text-[var(--color-cyan)]" />
            )}
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap">
          <button
            type="button"
            onClick={shareList}
            aria-label={`${listName} 목록 공유`}
            className="pressable tap-target px-2 py-1 text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
          >
            공유
          </button>
{list === "pack" && (
          <button
            type="button"
            onClick={() => importMut.mutate()}
            disabled={importMut.isPending}
            aria-label="지난 여행 체크리스트 가져오기"
            className="pressable tap-target px-2 py-1 text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)] disabled:opacity-50"
          >
            {importMut.isPending ? "가져오는 중…" : "가져오기"}
          </button>
          )}
          <button
            type="button"
            onClick={() => setMode({ kind: "create" })}
            className="pressable tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_18%,transparent)] text-micro font-mono tracking-wider uppercase"
          >
            <PlusIcon className="w-3 h-3" /> 추가
          </button>
          </div>
        </div>
        <div className="h-[2px] rounded-full bg-[color-mix(in_oklab,var(--color-cyan)_30%,transparent)] overflow-hidden">
          <div
            className="h-full bg-[var(--color-cyan)] transition-[width]"
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      </div>

      <div className="px-5 pt-4 pb-[calc(120px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-2 md:max-w-3xl md:mx-auto md:w-full">
        {/* 빈 화면에서 첫 항목을 추가하면 목록 화면으로 바뀌며 입력칸이 새로 생김 → 포커스 이어받기 */}
        <QuickAdd tripId={tripId} items={items} category={list === "buy" ? BUY : null} autoFocus={keepTyping} />
        <CommonItems tripId={tripId} items={items} suggestions={list === "buy" ? buySuggestions : suggestions} category={list === "buy" ? BUY : null} />
        {groups.map((g) => (
          <Fragment key={g.label ?? "all"}>
            {g.label && (
              <h3 className="mt-2 text-caption font-semibold text-[var(--color-text-3)]">
                {g.label} <span className="tabular-nums font-normal">{g.items.length}</span>
              </h3>
            )}
            {g.items.map((item) => (
              <ChecklistRow
                key={item.id}
                item={item}
                word={word(item.text)}
                rule={list === "buy" ? (item.done ? null : bringHomeRule(item.text, timezone)) : packRule(item.text, timezone)}
                onAsk={setAsking}
                onToggle={() => {
                  haptic();
                  updateMut.mutate({ id: item.id, done: !item.done });
                  if (list === "buy" && !item.done && onRecordExpense) {
                    // 장바구니를 비우듯 연달아 체크하면 한 번의 계산으로 묶음
                    const now = Date.now();
                    const texts = now - bought.current.at < 8000 ? [...bought.current.texts.filter((t) => t !== item.text), item.text] : [item.text];
                    bought.current = { at: now, texts };
                    showBought(texts);
                  }
                }}
                onEdit={() => setMode({ kind: "edit", item })}
                onDelete={() => deleteWithUndo(item.id, item.text)}
              />
            ))}
          </Fragment>
        ))}
        {/* 완료 항목은 아래로 모음 (Google Keep·Things 패턴) — 남은 것에 집중, 접기 가능 */}
        {doneItems.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowDone(!showDone)}
              aria-expanded={showDone}
              className="pressable tap-target self-start mt-3 mb-0.5 inline-flex items-center gap-1.5 text-caption font-semibold text-[var(--color-text-3)] hover:text-[var(--color-text)]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className={cn("w-3.5 h-3.5 transition-transform", showDone && "rotate-90")}
                aria-hidden
              >
                <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              완료 {doneItems.length}
            </button>
            {showDone &&
              doneItems.map((item) => (
                <ChecklistRow
                  key={item.id}
                  item={item}
                  onToggle={() => {
                    updateMut.mutate({ id: item.id, done: !item.done });
                    // 잘못 체크한 걸 바로 되돌림 — 경비 메모에 남지 않게
                    if (Date.now() - bought.current.at < 8000 && bought.current.texts.includes(item.text)) {
                      const texts = bought.current.texts.filter((t) => t !== item.text);
                      bought.current = { at: bought.current.at, texts };
                      if (texts.length > 0) showBought(texts);
                      else show({ slot: "bought", variant: "info", title: `'${item.text}' 다시 살 것으로` });
                    }
                  }}
                  onEdit={() => setMode({ kind: "edit", item })}
                  onDelete={() => deleteWithUndo(item.id, item.text)}
                />
              ))}
          </>
        )}
      </div>

      <AddressScreen
        open={ask != null}
        onOpenChange={(v) => !v && setAsking(null)}
        name={ask?.local ?? ""}
        address={ask?.reading ?? null}
        lang="ja-JP"
        onSpeak={canSpeak && ask ? () => speak(ask.local, "ja-JP") : undefined}
      />
      <ChecklistDialog
        tripId={tripId}
        open={mode != null}
        onOpenChange={(v) => !v && setMode(null)}
        mode={mode ?? { kind: "create" }}
        category={list === "buy" ? BUY : null}
      />
    </div>
  );
}

// 자주 챙기는 준비물 — 탭 한 번으로 추가, 이미 있는 건 숨김 (다 있으면 줄 자체가 사라짐).
// 여행지·기간에 맞춘 추천 (lib/checklist-suggest.ts) — 일본이면 Visit Japan Web·엔화, 2주 이상이면 장기 체류 항목
function CommonItems({
  tripId,
  items,
  suggestions,
  category = null,
}: {
  tripId: number;
  items: ChecklistItem[];
  suggestions: SuggestGroup[];
  category?: string | null;
}) {
  const createMut = useCreateChecklist(tripId);
  // "충전기" 가 이미 있으면 "충전기·보조배터리" 도 숨김 — 칩의 키워드 중 하나라도 들어간 항목이 있으면 있는 것으로
  const texts = items.map((c) => c.text.toLowerCase());
  const groups = suggestions
    .map((g) => ({ ...g, items: g.items.filter((t) => !t.split("·").some((kw) => texts.some((x) => x.includes(kw.toLowerCase())))) }))
    .filter((g) => g.items.length > 0);
  const left = groups.flatMap((g) => g.items);
  // 이미 3개 이상 적었으면 추천은 접어 둠 — 칩 열 개 가까이가 실제 목록을 아래로 밀어내던 것
  const [expanded, setExpanded] = useState(false);
  if (left.length === 0) return null;
  if (items.length >= 3 && !expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-expanded={false}
        className="pressable tap-target self-start mt-1 inline-flex items-center gap-1 h-8 text-caption text-[var(--color-text-3)] hover:text-[var(--color-text)]"
      >
        <Plus aria-hidden className="w-3.5 h-3.5" />
        추천 {left.length}개 보기
      </button>
    );
  }
  return (
    <div className="flex flex-col mt-1" role="group" aria-label={category ? "자주 사는 것" : "자주 챙기는 것"}>
      {groups.map((g, i) => {
        const chips = (
          <div className="flex flex-wrap gap-1.5">
            {g.items.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => createMut.mutate({ text: t, category })}
                className="pressable tap-target inline-flex items-center gap-1 px-2.5 h-8 rounded-[var(--radius-pill)] text-caption border border-dashed border-[var(--color-line-2)] text-[var(--color-text-2)] hover:text-[var(--color-text)]"
              >
                <Plus aria-hidden className="w-3.5 h-3.5" />
                {t}
              </button>
            ))}
            {/* 묶음째로 담고 필요 없는 건 목록에서 지우기 */}
            {g.items.length >= 4 && (
              <button
                type="button"
                onClick={() => g.items.forEach((t) => createMut.mutate({ text: t, category }))}
                className="pressable tap-target inline-flex items-center gap-1 px-2.5 h-8 rounded-[var(--radius-pill)] text-caption font-semibold border border-[var(--color-cyan)] text-[var(--color-cyan)]"
              >
                {groups.length > 1 ? "이 묶음 담기" : "전부 담기"} ({g.items.length})
              </button>
            )}
          </div>
        );
        if (groups.length === 1) return <Fragment key={g.label}>{chips}</Fragment>;
        return (
          // 첫 묶음만 펼쳐 둠 — 담아서 사라지면 다음 묶음이 첫째가 됨
          <details key={g.label} open={i === 0} className="group border-b border-[var(--color-line)] last:border-0">
            <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-11 flex items-center gap-1.5 text-caption font-semibold text-[var(--color-text-2)]">
              <ChevronRight aria-hidden className="w-3.5 h-3.5 text-[var(--color-text-3)] transition-transform group-open:rotate-90" />
              {g.label}
              <span className="font-normal tabular-nums text-[var(--color-text-3)]">{g.items.length}</span>
            </summary>
            <div className="pb-3">{chips}</div>
          </details>
        );
      })}
    </div>
  );
}

export function splitPastedList(raw: string): string[] {
  const seen = new Set<string>();
  return raw
    .split(/\r?\n/)
    .map((l) =>
      l
        .trim()
        // - • · * ☐ ☑ ✓ [ ] [x] 1. 2) 같은 머리 떼기
        .replace(/^(?:[-•·*▪◦☐☑✓✔]|\[[ xX]?\]|\d{1,2}[.)](?!\d))\s*/, "")
        .replace(/^(?:\[[ xX]?\])\s*/, "")
        .trim()
        .slice(0, 200),
    )
    .filter((l) => {
      if (!l || seen.has(l)) return false;
      seen.add(l);
      return true;
    })
    .slice(0, 50);
}

// 목록 위 인라인 빠른 추가 (Todoist·Things) — Enter 로 연달아 추가, 시트 안 열고 포커스 유지.
// 오프라인이어도 낙관적 추가 + 대기열.
function QuickAdd({
  tripId,
  items,
  category = null,
  autoFocus,
  onAdded,
}: {
  tripId: number;
  /** 지금 목록 — 이미 있거나 산 적 있는 것인지 */
  items: ChecklistItem[];
  category?: string | null;
  autoFocus?: boolean;
  onAdded?: () => void;
}) {
  const createMut = useCreateChecklist(tripId);
  const updateMut = useUpdateChecklist(tripId);
  const { show } = useToast();
  const [text, setText] = useState("");
  function add(texts: string[]) {
    const { create, reopen, already } = planQuickAdd(texts, items);
    for (const t of create) createMut.mutate({ text: t, category });
    for (const c of reopen) updateMut.mutate({ id: c.id, done: false });
    const names = (l: ChecklistItem[]) => l.map((c) => c.text).join(", ");
    if (reopen.length > 0) show({ variant: "success", title: `${names(reopen)} — 다시 목록에 올렸어`, duration: 3000 });
    else if (already.length > 0) show({ variant: "info", title: `${names(already)} — 이미 목록에 있어`, duration: 3000 });
    setText("");
    onAdded?.();
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const list = splitQuickAdd(text);
        if (list.length > 0) add(list);
      }}
      className="flex items-center gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--color-line-2)] px-3 focus-within:border-[var(--color-cyan)]"
    >
      <PlusIcon className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        // 메모장·카톡에서 여러 줄 목록을 붙여넣으면 input 이 줄바꿈을 지워 한 항목으로 뭉개졌음 →
        // 줄마다(글머리 기호·번호·체크박스 떼고) 따로 추가
        onPaste={(e) => {
          const raw = e.clipboardData.getData("text");
          if (!/\n/.test(raw)) return;
          const lines = splitPastedList(raw);
          if (lines.length < 2) return;
          e.preventDefault();
          add(lines);
        }}
        placeholder={category === BUY ? "예: 우유, 계란, 치약" : "빠르게 추가 (쉼표로 여러 개)"}
        enterKeyHint="enter"
        aria-label="체크리스트 빠른 추가"
        data-quick-input
        autoFocus={autoFocus}
        maxLength={200}
        // 포커스 표시는 바깥 틀(focus-within cyan)이 담당 — 전역 focus ring 이 겹쳐 보이지 않게
        className="flex-1 min-w-0 h-11 bg-transparent outline-none focus-visible:shadow-none! text-body placeholder:text-[var(--color-text-4)]"
      />
    </form>
  );
}

function ChecklistRow({
  item,
  word,
  rule,
  onAsk,
  onToggle,
  onEdit,
  onDelete,
}: {
  item: ChecklistItem;
  /** 살 것: 일본어 상품 이름 */
  word?: BuyWord | null;
  /** 준비물: 짐 규정 한 줄 (안 챙긴 것만) */
  rule?: string | null;
  onAsk?: (w: BuyWord) => void;
  onToggle: () => void;
  onEdit: () => void;
  // 왼쪽으로 밀어 삭제 (되돌리기 토스트)
  onDelete: () => void;
}) {
  return (
    <SwipeRow
      className="rounded-[var(--radius-md)]"
      overlap={12}
      actions={
        <button
          type="button"
          onClick={onDelete}
          aria-label={`${item.text} 삭제`}
          className="pressable w-full h-full flex items-center justify-center bg-[var(--color-danger)] text-[var(--color-app)]"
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
    <div data-find={`check-${item.id}`} className="group flex items-center gap-3 max-[359px]:gap-1 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-line-2)] transition-colors">
      {/* 행(체크박스+글자) 어디를 눌러도 체크 — 가게에서 장보며 엄지로 (예전엔 글자를 누르면 편집 시트) */}
      <button
        type="button"
        onClick={onToggle}
        className="pressable flex-1 min-w-0 flex items-center gap-3 pl-3 py-2.5 min-h-[44px] text-left"
        aria-label={`${item.text} ${item.done ? "완료 취소" : "완료"}${rule ? ` — ${rule}` : ""}`}
        aria-pressed={item.done}
      >
        <span
          aria-hidden
          className={cn(
            "shrink-0 w-5 h-5 rounded-[var(--radius-sm)] border-[1.5px] flex items-center justify-center transition-colors",
            item.done
              ? "bg-[var(--color-cyan)] border-[var(--color-cyan)]"
              : "border-[var(--color-line-2)] bg-transparent",
          )}
        >
          {item.done && (
            <CheckIcon className="w-3 h-3 text-[var(--color-app)]" strokeWidth={3} />
          )}
        </span>
        <span
          className={cn(
            "flex-1 min-w-0 break-words text-body",
            item.done
              ? "line-through text-[var(--color-text-3)]"
              : "text-[var(--color-text)]",
          )}
        >
          {item.text}
          {word && word.ja !== item.text && <span lang="ja-JP" className="block text-caption text-[var(--color-text-3)]">{word.ja}</span>}
          {rule && <span className="block text-caption leading-snug text-[var(--color-text-3)]">{rule}</span>}
        </span>
      </button>
      {word && onAsk && (
        <button
          type="button"
          onClick={() => onAsk(word)}
          aria-label={`${item.text} 점원에게 보여주기`}
          className="pressable tap-target shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-cyan)] hover:bg-[var(--color-elevated)]"
        >
          <MessageCircleQuestion aria-hidden className="w-[18px] h-[18px]" />
        </button>
      )}
      <button
        type="button"
        onClick={onEdit}
        aria-label={`${item.text} 편집`}
        className="pressable tap-target shrink-0 mr-1 w-9 h-9 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)] hover:bg-[var(--color-elevated)]"
      >
        <Pencil aria-hidden className="w-4 h-4" />
      </button>
    </div>
    </SwipeRow>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className ?? "w-4 h-4"} aria-hidden>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon({
  className,
  strokeWidth = 2,
}: {
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M5 12l5 5L20 7"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
