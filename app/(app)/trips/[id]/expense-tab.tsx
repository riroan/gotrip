"use client";

// 경비 탭 — 현장에서 바로 기록 (Trabee Pocket 류). 통화별 합계, 날짜별 목록, 밀어서 삭제(되돌리기).
// 오프라인에서도 기록 → 대기열 → 연결되면 전송.
import { dateFormat } from "@/lib/intl";
import { useToast } from "@/lib/toast";
import { Banknote, Ellipsis, Minus, Plus } from "lucide-react";
import { CATEGORIES } from "./expense-categories";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  useCreateExpense,
  useUpdateExpense,
  useDeleteExpenseWithUndo,
  savedItemId,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { SwipeRow, chipClass, useConfirm } from "@/components/ui";
import { cn } from "@/lib/utils";
import { compactAmount, defaultCurrency, expenseSummaryText, expensesToCsv, formatMoney, isTaxFreeCandidate, totalsByCurrency, spendTrend } from "@/lib/money";
import { commonCurrency, totalInKrw } from "@/lib/fx";
import { BudgetCard } from "./budget-card";
import { WalletCard } from "./wallet-card";
import { ExpenseCalendar } from "./expense-calendar";
import { TravelWalletImport } from "./travelwallet-import";
import { ReceiptDialog } from "./receipt";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { useShareText } from "@/lib/hooks/use-share-text";
import { formatDayMarker } from "@/lib/trip-helpers";
import { haptic } from "@/lib/haptic";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { useTripLocalDate } from "@/lib/hooks/use-trip-local-date";
import type { ExpenseCreateInput } from "@/lib/schemas/expense";
import { addDaysUtc } from "@/lib/day-count";
import { placeLabel } from "@/lib/place-label";
import { cashOnly } from "@/lib/weekday-notes";
import { revealWhenReady } from "@/lib/reveal";
import { cleanAmount, isExpression, parseAmount } from "@/lib/amount-input";
import { guessExpenseCategory } from "@/lib/expense-guess";
import { soundsLike } from "@/lib/sound-match";
import { AmountHelpers } from "./amount-helpers";

type Expense = TripDetail["expenses"][number];

const RECENT_DATES = 7;
// 날짜 선택의 '출발 전'
const PRE = -1;
// '자주' 칩의 시작 값 — 기록이 없을 때 나라별로 흔한 지출 (분류도 같이 채움)
const STARTER_MEMOS: Record<string, { memo: string; category: string }[]> = {
  "Asia/Tokyo": [
    { memo: "편의점", category: "food" },
    { memo: "슈퍼", category: "living" },
    { memo: "전철", category: "transport" },
    { memo: "IC카드 충전", category: "transport" },
    { memo: "카페", category: "food" },
    { memo: "드럭스토어", category: "living" },
    { memo: "코인세탁", category: "living" },
  ],
  "Asia/Taipei": [
    { memo: "편의점", category: "food" },
    { memo: "버블티", category: "food" },
    { memo: "MRT", category: "transport" },
    { memo: "야시장", category: "food" },
    { memo: "까르푸", category: "living" },
  ],
  "Asia/Bangkok": [
    { memo: "세븐일레븐", category: "food" },
    { memo: "그랩", category: "transport" },
    { memo: "BTS·MRT", category: "transport" },
    { memo: "마사지", category: "etc" },
    { memo: "길거리 음식", category: "food" },
  ],
  "Asia/Ho_Chi_Minh": [
    { memo: "그랩", category: "transport" },
    { memo: "커피", category: "food" },
    { memo: "쌀국수", category: "food" },
    { memo: "편의점", category: "food" },
    { memo: "마사지", category: "etc" },
  ],
};
// 출발 전에 미리 내는 것
const PRETRIP_MEMOS = [
  { memo: "항공권", category: "etc" },
  { memo: "숙소", category: "stay" },
  { memo: "여행자 보험", category: "etc" },
  { memo: "이심", category: "etc" },
  { memo: "입장권", category: "sight" },
  { memo: "짐 부치기", category: "etc" },
];
const STARTER_DEFAULT = [
  { memo: "식사", category: "food" },
  { memo: "카페", category: "food" },
  { memo: "교통", category: "transport" },
  { memo: "장보기", category: "living" },
];
// 소수점 없는 통화 — 금액 칸을 숫자 키패드로
const NO_DECIMAL = new Set(["JPY", "KRW", "TWD", "VND"]);
const catOf = (v: string | null) => CATEGORIES.find((c) => c.value === v);
// CATEGORIES 와 같은 순서
const CAT_COLORS = [
  "var(--color-food)",
  "var(--color-cyan)",
  "var(--color-amber)",
  "var(--color-sight)",
  "var(--color-violet)",
  "var(--color-living)",
  "var(--color-text-4)",
];

export function ExpenseTab({
  trip,
  prefill,
  focus,
}: {
  trip: TripDetail;
  /** 다른 탭에서 넘어온 기록 (예: '살 것' 체크 → 메모·분류 채움, 금액 칸 포커스) */
  prefill?: { memo: string; category?: string; amount?: string; cash?: boolean; key: number; dayIdx?: number } | null;
  /** 찾기에서 고른 경비 — 그 메모(또는 금액)로 거른 목록으로 */
  focus?: { query: string; key: number } | null;
}) {
  const createMut = useCreateExpense(trip.id);
  const { show } = useToast();
  const confirm = useConfirm();
  const deleteWithUndo = useDeleteExpenseWithUndo(trip.id);
  const updateMut = useUpdateExpense(trip.id);
  // 수정 중인 경비 id (목록에서 탭하면 위 입력폼이 수정 모드로)
  const [editing, setEditingId] = useState<number | null>(null);
  // 고치는 사이 저장돼 진짜 id 가 생겼으면 그걸로
  const editingId = editing == null ? null : savedItemId(editing) ?? editing;
  // 목록 아래쪽 기록을 고치면 맨 위 입력폼으로 올라감 → 끝나면 보던 줄로 (전엔 맨 위에 남아서 그 줄을 다시 찾아야 했음)
  const cameFrom = useRef<{ id: number; top: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const from = cameFrom.current;
    if (editing != null || !from) return;
    cameFrom.current = null;
    (document.activeElement as HTMLElement | null)?.blur(); // 키보드가 떠 있으면 목록을 가림
    const row = document.querySelector(`[data-expense="${savedItemId(from.id) ?? from.id}"]`);
    window.scrollTo({ top: row ? window.scrollY + row.getBoundingClientRect().top - from.top : from.y });
  }, [editing]);

  const localCur = defaultCurrency(trip.timezone);
  // 통화 선택지: 현지 통화 + 원화 + 이 여행에서 쓴 다른 통화
  const currencies = useMemo(() => {
    const set = new Set([localCur, "KRW", ...trip.expenses.map((e) => e.currency)]);
    return [...set];
  }, [localCur, trip.expenses]);

  const nowMin = useNowMinute();
  const startIso = trip.startDate.slice(0, 10);
  const today = useTripLocalDate(trip.timezone);
  const todayIdx = trip.days.findIndex((d) => d.date.slice(0, 10) === today);
  const beforeTrip = today < startIso;
  let lateNight = false;
  try {
    lateNight = !!nowMin && Number(dateFormat("en-GB", { timeZone: trip.timezone, hour: "2-digit", hourCycle: "h23" }).format(nowMin)) < 4;
  } catch {
    /* 잘못된 시간대 */
  }
  const [amount, setAmount] = useState(() => cleanAmount(prefill?.amount ?? ""));
  // '자주' 칩이 채워 넣은 금액
  const [autoAmount, setAutoAmount] = useState("");
  const amountRef = useRef<HTMLInputElement>(null);
  const [currency, setCurrency] = useState(beforeTrip && !prefill ? "KRW" : localCur);
  const [category, setCategory] = useState<string | null>(
    () => prefill?.category ?? guessExpenseCategory(prefill?.memo ?? "", trip.expenses) ?? (beforeTrip ? "etc" : "food"),
  );
  // 메모를 적으면 분류를 짐작 — 직접 고른 분류는 안 건드림. auto: 짐작하기 전 분류 (메모를 지우면 되돌림)
  const [picked, setPicked] = useState(!!prefill?.category);
  const [auto, setAuto] = useState<string | null>(null);
  const [memo, setMemo] = useState(prefill?.memo ?? "");
  // 현금 결제 — 직전 기록을 따라감 (현금 위주로 쓰는 사람은 매번 안 눌러도 되게)
  // 메모에 '현금만' 인 장소에서 넘어온 기록('다녀왔어 → 쓴 돈 기록')이면 현금으로 — 지갑 잔액이 맞게
  const [cash, setCash] = useState(
    !!prefill?.cash ||
      (!!prefill && trip.places.some((p) => placeLabel(p) === prefill.memo && cashOnly(p.notes))) ||
      !!trip.expenses[trip.expenses.length - 1]?.cash,
  );
  // 분류 필터 — 한 달 치 기록에서 '식비만', '생활만' 골라 보기
  const [catFilter, setCatFilter] = useState<string | null>(null);
  // 메모 검색 — 한 달이면 기록이 수백 건. "Suica 충전 얼마 했지?" 를 바로
  const [memoQ, setMemoQ] = useState("");
  // 달력에서 고른 날
  const [dayFilter, setDayFilter] = useState<string | null>(null);
  const [seenFocus, setSeenFocus] = useState<number | null>(null);
  if (focus && focus.key !== seenFocus) {
    setSeenFocus(focus.key);
    setMemoQ(focus.query);
    setCatFilter(null);
    setDayFilter(null);
  }
  const focusKey = focus?.key;
  useEffect(() => {
    if (focus) return revealWhenReady('[data-find="expense-filter"]', "start");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);
  const memoKey = memoQ.trim().toLowerCase();
  const filtering = !!catFilter || !!memoKey || !!dayFilter;
  // 한 달 치 날짜 목록은 길어서 최근 며칠만 먼저 (분류 필터 중엔 전부)
  const [showAllDates, setShowAllDates] = useState(false);
  // 기록 날짜: 여행 중이면 오늘, 출발 전이면 '출발 전'(PRE — 항공권·보증금), 끝났으면 첫날
  // 끝난 여행에 뒤늦게 적는 건 대개 마지막 날 것 (첫날로 들어갔음)
  const [dayIdx, setDayIdx] = useState(prefill?.dayIdx ?? (beforeTrip ? PRE : todayIdx >= 0 ? todayIdx : Math.max(0, trip.days.length - 1)));
  // 고치는 기록이 여행 기간 밖이면 그 날짜 그대로 (예전엔 저장하면 첫날로 바뀌었음)
  const [outsideDate, setOutsideDate] = useState<string | null>(null);
  // 고치기 전의 새 기록 칸 — 고치고 나면 그대로 되돌림 (안 그러면 다음 기록이 고친 기록의 옛 날짜·통화로 들어감)
  const [writing, setWriting] = useState(false); // 금액 칸을 한 번이라도 누름 — 계산 줄 자리를 미리 잡아 둠
  const [draft, setDraft] = useState<Pick<ExpenseCreateInput, "currency"> & { amount: string; category: string | null; memo: string; cash: boolean; dayIdx: number } | null>(null);
  // 앱을 켜 둔 채 자정을 넘기면 '오늘'이던 날짜 칸도 새 날로 (직접 고른 다른 날은 그대로)
  const [seenToday, setSeenToday] = useState(today);
  if (today !== seenToday) {
    setSeenToday(today);
    const was = seenToday < startIso ? PRE : trip.days.findIndex((d) => d.date.slice(0, 10) === seenToday);
    const now = trip.days.findIndex((d) => d.date.slice(0, 10) === today);
    if (now >= 0 && was !== now) {
      if (editing == null && dayIdx === was) {
        setDayIdx(now);
        // 여행 첫날이 됐으면 현지 통화·식비로
        if (was === PRE && amount === "") {
          setCurrency(localCur);
          setCategory("food");
        }
      }
      if (draft?.dayIdx === was) setDraft({ ...draft, dayIdx: now });
    }
  }
  const preDate = outsideDate ?? (beforeTrip ? today : addDaysUtc(startIso, -1).toISOString().slice(0, 10));

  const totals = useMemo(() => totalsByCurrency(trip.expenses), [trip.expenses]);
  // 주별·날짜별 그래프는 여행 중 기록의 통화로 — 출발 전에 원화로 낸 것만 있으면 그래프는 비움
  const tripMain = useMemo(() => {
    const end = trip.endDate.slice(0, 10);
    return totalsByCurrency(trip.expenses.filter((e) => e.spentOn.slice(0, 10) >= startIso && e.spentOn.slice(0, 10) <= end))[0]?.[0] ?? null;
  }, [trip.expenses, startIso, trip.endDate]);
  const cashTotals = useMemo(() => totalsByCurrency(trip.expenses.filter((e) => e.cash)), [trip.expenses]);
  // 외화가 섞여 있으면 "≈ ₩" 대략 환산 (모든 통화 환율을 알 때만)
  // 입력 중인 통화도 포함 → 금액 칸 아래 실시간 "≈ ₩"
  const rates = useKrwRates([...totals.map(([c]) => c), currency]);
  const [peopleRaw, setPeopleRaw] = useLocalStorageString(`gotrip:split:${trip.id}`);
  const people = Math.max(1, Number.parseInt(peopleRaw ?? "1", 10) || 1);
  const setPeople = (n: number) => setPeopleRaw(String(n));
  const shareText = useShareText();
  const [receiptOpen, setReceiptOpen] = useState(false);
  async function exportCsv() {
    const csv = expensesToCsv(trip.expenses, (c) => catOf(c)?.label ?? "기타", (cur) => rates?.[cur]);
    const file = new File([csv], `${trip.title} 경비.csv`, { type: "text/csv" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `${trip.title} 경비` });
      } catch {
        /* 공유 시트 닫음 */
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function shareSummary() {
    void shareText({
      title: `${trip.title} 경비`,
      text: expenseSummaryText(trip.title, trip.expenses, people, (d) => formatDayMarker(`${d}T00:00:00Z`), trip.startDate),
      copied: "정산 내용을 복사했어",
    });
  }
  // 분류별 비율 — 환율을 알면 원화로 합쳐서(카드로 낸 숙소·항공권도), 모르면 주 통화만
  const breakdown = useMemo(() => {
    const { value } = commonCurrency(totals, rates);
    const sum = trip.expenses.reduce((a, e) => a + value(e.amount, e.currency), 0);
    if (sum <= 0) return [];
    return CATEGORIES.map((c, i) => {
      const list = trip.expenses.filter((e) => (e.category ?? "etc") === c.value);
      const v = list.reduce((a, e) => a + value(e.amount, e.currency), 0);
      return { ...c, n: list.length, pct: (v / sum) * 100, color: CAT_COLORS[i] };
      // 비율엔 못 넣어도(환율 모름) 걸러 보는 단추는 있어야
    }).filter((b) => b.n > 0).sort((a, b) => b.pct - a.pct);
  }, [totals, rates, trip.expenses]);
  // 자주 쓴 메모 — 한 달 살기처럼 매일 비슷한 지출(편의점·슈퍼·코인세탁)을 한 번에 채우기
  const frequent = useMemo(() => {
    const m = new Map<string, { memo: string; category: string | null; n: number; last: number; prev?: Expense; same?: Expense }>();
    trip.expenses.forEach((e, i) => {
      const k = e.memo?.trim();
      if (!k) return;
      const cur = m.get(k);
      m.set(k, {
        memo: k,
        category: e.category,
        n: (cur?.n ?? 0) + 1,
        last: Math.max(cur?.last ?? 0, i),
        prev: e,
        // 최근 두 번 금액이 같으면(코인세탁 300엔·지하철 240엔) 칩 한 번으로 금액까지
        same: cur?.prev && cur.prev.amount === e.amount && cur.prev.currency === e.currency ? e : undefined,
      });
    });
    const mine = [...m.values()].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, 6);
    // 기록이 적은 여행 초반엔 그 나라에서 흔한 지출로 채움 (내 기록이 쌓이면 자연스럽게 밀려남)
    const starters = (dayIdx === PRE ? PRETRIP_MEMOS : (STARTER_MEMOS[trip.timezone] ?? STARTER_DEFAULT))
      .filter((st) => !m.has(st.memo))
      .map((st) => ({ ...st, n: 0, last: -1, same: undefined }));
    // 출발 전엔 아직 안 적은 준비 비용이 먼저 — 항공권을 두 번 적을 일은 드묾
    return (dayIdx === PRE ? [...starters, ...mine] : [...mine, ...starters]).slice(0, 6);
  }, [trip.expenses, trip.timezone, dayIdx]);
  // 2주 이상 여행: 주 통화 기준 주차별 합계 (한 달 살기에서 "이번 주 얼마 썼지")
  const weekly = useMemo(() => {
    const main = tripMain;
    if (!main || trip.days.length < 14) return null;
    const start = Date.parse(trip.startDate.slice(0, 10) + "T00:00:00Z");
    const weeks = Array.from({ length: Math.ceil(trip.days.length / 7) }, () => 0);
    let stay = 0;
    for (const e of trip.expenses) {
      if (e.currency !== main) continue;
      const w = Math.floor((Date.parse(e.spentOn.slice(0, 10) + "T00:00:00Z") - start) / (7 * 86400000));
      if (w >= 0 && w < weeks.length) {
        weeks[w] += e.amount;
        if (e.category === "stay") stay += e.amount;
      }
    }
    const max = Math.max(...weeks, 1);
    const thisWeek = todayIdx >= 0 ? Math.floor(todayIdx / 7) : -1;
    // 하루 평균 생활비 — 여행 중에만 (오늘까지 일수로). 숙소(선불 월세)는 빼야 실제 생활 페이스
    const daysSoFar = todayIdx >= 0 ? todayIdx + 1 : 0;
    const perDay = daysSoFar > 0 ? (weeks.reduce((a, v) => a + v, 0) - stay) / daysSoFar : null;
    return { main, weeks, max, thisWeek, perDay, daysSoFar, stay };
  }, [tripMain, trip.days.length, trip.startDate, trip.expenses, todayIdx]);
  const trend = useMemo(
    () => (weekly && todayIdx >= 0 ? spendTrend(trip.expenses, weekly.main, trip.startDate, todayIdx) : null),
    [weekly, todayIdx, trip.expenses, trip.startDate],
  );
  const byDate = useMemo(() => {
    const m = new Map<string, Expense[]>();
    // 같은 날짜 안에선 최근 기록 먼저 — 아직 저장 전(음수 임시 id)인 방금 기록이 맨 위
    const recency = (id: number) => (id < 0 ? 1e15 - id : id);
    const src = trip.expenses.filter(
      (e) =>
        (!dayFilter || e.spentOn.slice(0, 10) === dayFilter) &&
        (!catFilter || (e.category ?? "etc") === catFilter) &&
        (!memoKey ||
          !!e.memo?.toLowerCase().includes(memoKey) ||
          // 카드 내역은 영어 이름 — '이치란' 으로 'ICHIRAN DOTONBORI' 도
          memoKey.split(/\s+/).every((w) => soundsLike(w, e.memo)) ||
          // 숫자로 찾으면 금액으로도 ('1200' · '1,200' → 1,200엔 기록)
          (/^[\d,.]+$/.test(memoKey) && String(e.amount) === memoKey.replace(/,/g, ""))),
    );
    for (const e of [...src].sort(
      (a, b) => b.spentOn.localeCompare(a.spentOn) || recency(b.id) - recency(a.id),
    )) {
      const k = e.spentOn.slice(0, 10);
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()];
  }, [trip.expenses, catFilter, memoKey, dayFilter]);
  const amountNum = parseAmount(amount);
  const summed = isExpression(amount) && amountNum > 0;
  const inputKrw =
    currency !== "KRW" && amountNum > 0 && rates?.[currency] ? Math.round(amountNum * rates[currency]) : null;
  const krw = rates && totals.some(([c]) => c !== "KRW") ? totalInKrw(totals, rates) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseAmount(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    if (n > 1e9) {
      show({ variant: "error", title: "금액이 너무 커", description: "10억을 넘는 금액은 기록할 수 없어. 0 을 더 누르지 않았는지 봐줘." });
      return;
    }
    // 0 을 몇 개 더 누른 실수 막기 — 원화로 500만 원쯤 넘으면 한 번 물어봄 (환율을 모르면 금액 그대로 비교)
    const asKrw = currency === "KRW" ? n : rates?.[currency] ? n * rates[currency] : n;
    if (asKrw >= 5_000_000) {
      const ok = await confirm({
        title: `${formatMoney(n, currency)} 맞아?`,
        description: currency !== "KRW" && rates?.[currency] ? `원화로 약 ${formatMoney(Math.round(asKrw), "KRW")}` : undefined,
        confirmLabel: "맞아, 기록",
        tone: "warn",
      });
      if (!ok) return;
    }
    const spentOn = (dayIdx === PRE ? preDate : (trip.days[dayIdx]?.date ?? trip.startDate)).slice(0, 10);
    haptic();
    const payload = {
      amount: n,
      currency,
      category: category as ExpenseCreateInput["category"],
      memo: memo.trim() || null,
      cash,
      spentOn,
    };
    if (editingId != null) {
      updateMut.mutate({ id: editingId, ...payload });
    } else {
      createMut.mutate(payload);
    }
    // 기록 폼이 맨 위라 아래 목록이 안 보일 수 있음 → 무엇이 저장됐는지 한 줄로
    const dayLabel =
      dayIdx === PRE
        ? spentOn < startIso ? " · 출발 전" : ` · ${formatDayMarker(`${spentOn}T00:00:00Z`)}`
        : dayIdx === todayIdx ? "" : ` · ${formatDayMarker(`${spentOn}T00:00:00Z`)}`;
    show({
      variant: "success",
      title: `${formatMoney(n, currency)} ${editingId != null ? "수정했어" : "기록했어"}`,
      description: `${payload.memo ?? catOf(category)?.label ?? "경비"}${cash ? " · 현금" : ""}${dayLabel}`,
    });
    if (editingId != null) leaveEdit();
    else {
      setAmount("");
      setMemo("");
      setPicked(false);
      setAuto(null);
    }
  }
  function typeMemo(v: string) {
    setMemo(v);
    if (picked || editing != null) return;
    const guess = guessExpenseCategory(v, trip.expenses);
    if (guess) {
      if (auto == null) setAuto(category);
      setCategory(guess);
    } else if (auto != null) {
      setCategory(auto);
      setAuto(null);
    }
  }
  // 고치기를 마치면 적던 새 기록으로
  function leaveEdit() {
    setEditingId(null);
    setOutsideDate(null);
    setAmount(draft?.amount ?? "");
    setMemo(draft?.memo ?? "");
    if (draft) {
      setCurrency(draft.currency);
      setCategory(draft.category);
      setCash(draft.cash);
      setDayIdx(draft.dayIdx);
    }
    setDraft(null);
  }

  function startEdit(e: Expense) {
    // 고치다가 다른 기록을 눌러도 처음 적던 걸 기억
    if (editing == null) setDraft({ amount, currency, category, memo, cash, dayIdx });
    setEditingId(e.id);
    const row = document.querySelector(`[data-expense="${e.id}"]`);
    // 한 화면 안에서 고칠 땐 그대로 둠
    cameFrom.current = row && window.scrollY > 300 ? { id: e.id, top: row.getBoundingClientRect().top, y: window.scrollY } : null;
    setAmount(String(e.amount));
    setCurrency(e.currency);
    setCategory(e.category);
    setMemo(e.memo ?? "");
    setCash(!!e.cash);
    const idx = trip.days.findIndex((d) => d.date.slice(0, 10) === e.spentOn.slice(0, 10));
    setDayIdx(idx >= 0 ? idx : PRE);
    setOutsideDate(idx >= 0 ? null : e.spentOn.slice(0, 10));
    // 멀면 바로 — 한 달치 목록을 거슬러 올라가는 동안 기다리지 않게
    window.scrollTo({ top: 0, behavior: window.scrollY > 1500 ? "auto" : "smooth" });
  }
  function removeRow(id: number, label: string) {
    deleteWithUndo(id, label);
    // 고치던 기록을 밀어서 지우면 고치기도 끝
    if (id === editingId) leaveEdit();
  }

  const chip = chipClass;
  // 목록 행 콜백은 ref 로 최신 함수를 부르되 참조는 고정 — ExpenseGroups memo 유지
  const startEditRef = useRef(startEdit);
  const deleteRef = useRef(removeRow);
  useEffect(() => {
    startEditRef.current = startEdit;
    deleteRef.current = removeRow;
  });
  const onEditRow = useCallback((e: Expense) => startEditRef.current(e), []);
  const onDeleteRow = useCallback((id: number, label: string) => deleteRef.current(id, label), []);
  // 고른 날의 기록이 달력 바로 아래라 보통 이미 보이지만, 화면 밖이면 거기로
  const onSelectDay = useCallback((iso: string | null) => {
    setDayFilter(iso);
    if (iso) revealWhenReady('[data-find="expense-filter"]', "nearest");
  }, []);
  const visibleGroups = useMemo(
    () => (showAllDates || filtering ? byDate : byDate.slice(0, RECENT_DATES)),
    [showAllDates, filtering, byDate],
  );


  return (
    <div className="flex-1 flex flex-col px-5 pt-4 pb-[calc(120px+env(safe-area-inset-bottom))] md:pb-28 gap-4 md:max-w-3xl md:mx-auto md:w-full">
      {/* 빠른 기록 — 가장 자주 하는 일이라 맨 위 (예산·지갑·합계는 그 아래) */}
      <form onSubmit={submit} aria-label="경비 기록" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5 flex flex-col gap-2.5">
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0 flex">
          <input
            ref={amountRef}
            value={amount}
            onChange={(e) => setAmount(cleanAmount(e.target.value))}
            // 엔·원은 소수점이 없어 숫자 키패드(더 큰 버튼)로
            inputMode={NO_DECIMAL.has(currency) ? "numeric" : "decimal"}
            enterKeyHint="done"
            placeholder="금액"
            aria-label="금액"
            data-quick-input
            onFocus={() => setWriting(true)}
            autoFocus={!!prefill}
            className={cn(
              "flex-1 min-w-0 h-11 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-title font-bold tabular-nums outline-none focus:border-[var(--color-cyan)]",
              (inputKrw != null || summed) && "pr-28",
            )}
          />
          {(inputKrw != null || summed) && (
            <span
              aria-live="polite"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-right text-caption leading-tight text-[var(--color-text-3)] tabular-nums"
            >
              {/* 1200+350 을 넣으면 합계를 먼저 */}
              {summed && <b className="block text-[var(--color-text)]">= {amountNum.toLocaleString("ko-KR")}</b>}
              {inputKrw != null && <>≈ {formatMoney(inputKrw, "KRW")}</>}
            </span>
          )}
          </div>
          <button
            type="submit"
            disabled={!(amountNum > 0)}
            className="pressable shrink-0 h-11 px-4 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] font-semibold disabled:opacity-40"
          >
            {editingId != null ? "수정 저장" : "기록"}
          </button>
          {editingId != null && (
            <button
              type="button"
              onClick={leaveEdit}
              className="pressable shrink-0 h-11 px-3 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-caption"
            >
              취소
            </button>
          )}
        </div>
        {/* '자주' 칩이 채운 금액엔 아직 안 보임 — 줄이 끼어들며 방금 누른 칩이 손가락 밑에서 밀렸음. 금액 칸을 누르면 나옴 */}
        {(writing || amount !== autoAmount) && <AmountHelpers amount={amount} currency={currency} onChange={setAmount} inputRef={amountRef} keepRow={writing} />}
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          <div className="flex gap-1.5" role="group" aria-label="통화">
            {currencies.map((c) => (
              <button key={c} type="button" onClick={() => setCurrency(c)} aria-pressed={currency === c} className={chip(currency === c)}>
                {c}
              </button>
            ))}
          </div>
          <span aria-hidden className="shrink-0 w-px my-1.5 bg-[var(--color-line)]" />
          <button
            type="button"
            onClick={() => setCash((v) => !v)}
            aria-pressed={cash}
            className={cn(chip(cash), "shrink-0 inline-flex items-center gap-1")}
          >
            <Banknote aria-hidden className="w-3.5 h-3.5" />
            현금
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="분류">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => {
                setCategory(c.value);
                setPicked(true);
              }}
              aria-pressed={category === c.value}
              className={cn(chip(category === c.value), "inline-flex items-center")}
            >
              <c.Icon aria-hidden className="w-3.5 h-3.5 mr-1" />
              {c.label}
            </button>
          ))}
        </div>
        {/* 일본 면세: 같은 날 같은 가게 세전 5,000엔↑ — 2026.11 부터 출국 때 공항 환급이라 영수증 보관이 핵심 */}
        {isTaxFreeCandidate({ amount: amountNum, currency, category }) && (
          <p role="status" className="text-micro text-[var(--color-amber)] leading-snug">
            5,000엔 이상(세전)이면 면세 가능 — 여권 보여주기. 여기서 쓸 것과 가져갈 것은 영수증을 나눠야 출국 때 돌려받아
          </p>
        )}
        {frequent.length > 0 && editingId == null && (
          <div className="scroll-fade-x flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] -mx-0.5 pl-0.5" role="group" aria-label="자주 쓴 메모">
            {/* 분류 칩과 헷갈리지 않게 — 라벨 + 점선 (누르면 메모·분류를 한 번에 채움) */}
            <span aria-hidden className="shrink-0 text-micro text-[var(--color-text-3)]">자주</span>
            {frequent.map((f) => {
              const C = catOf(f.category)?.Icon;
              return (
                <button
                  key={f.memo}
                  type="button"
                  onClick={() => {
                    setMemo(f.memo);
                    if (f.category) setCategory(f.category);
                    // 적던 금액이 있으면 건드리지 않음 (칩이 채운 값은 다음 칩이 바꿀 수 있게)
                    if (amount === "" || amount === autoAmount) {
                      const v = f.same ? String(f.same.amount) : "";
                      setAmount(v);
                      setAutoAmount(v);
                      if (f.same) setCurrency(f.same.currency);
                    }
                  }}
                  aria-pressed={memo === f.memo}
                  className={cn(chip(memo === f.memo), "shrink-0 inline-flex items-center max-w-[12rem]", memo !== f.memo && "border-dashed")}
                >
                  {C && <C aria-hidden className="w-3.5 h-3.5 mr-1 shrink-0" />}
                  <span className="truncate">{f.memo}</span>
                  {f.same && <span className="ml-1 shrink-0 tabular-nums text-[var(--color-text-3)]">{f.same.amount.toLocaleString("ko-KR")}</span>}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex gap-2 max-[359px]:flex-wrap">
          <input
            value={memo}
            onChange={(e) => typeMemo(e.target.value)}
            maxLength={200}
            placeholder="메모 (선택)"
            enterKeyHint="done"
            aria-label="메모"
            className="flex-1 min-w-0 max-[359px]:basis-full h-11 md:h-9 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-body-s outline-none focus:border-[var(--color-cyan)]"
          />
          <select
            value={dayIdx}
            onChange={(e) => setDayIdx(Number(e.target.value))}
            aria-label="날짜"
            className="shrink-0 max-[359px]:flex-1 h-11 md:h-9 pl-3 pr-8 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-caption"
          >
            <option value={PRE}>
              {preDate < startIso ? "출발 전" : "여행 뒤"} · {formatDayMarker(`${preDate}T00:00:00Z`)}
            </option>
            {trip.days.map((d, i) => (
              <option key={d.id} value={i}>
                D{i + 1} · {formatDayMarker(d.date)}
              </option>
            ))}
          </select>
        </div>
        {/* 새벽(0~4시)엔 대개 어젯밤 이자카야·편의점 — 날짜가 바뀐 걸 모르고 오늘로 적기 쉬움 */}
        {lateNight && editingId == null && dayIdx === todayIdx && todayIdx > 0 && (
          <button
            type="button"
            onClick={() => setDayIdx(todayIdx - 1)}
            className="pressable tap-target self-start text-caption text-[var(--color-cyan)]"
          >
            어젯밤에 쓴 거면 어제(D{todayIdx} · {formatDayMarker(trip.days[todayIdx - 1].date)})로
          </button>
        )}
        {editingId != null && (
          // 스와이프를 모르거나 데스크탑이면 지울 방법이 없었음 — 수정 중에 바로 삭제(되돌리기 토스트)
          <button
            type="button"
            onClick={() => {
              const e = trip.expenses.find((x) => x.id === editingId);
              if (e) deleteWithUndo(e.id, `${e.memo ?? catOf(e.category)?.label ?? "경비"} ${formatMoney(e.amount, e.currency)}`);
              leaveEdit();
            }}
            className="pressable tap-target self-start text-caption text-[var(--color-danger)]"
          >
            이 기록 삭제
          </button>
        )}
      </form>

      {/* 예산 — 긴 여행(한 달 살기)에서 페이스 확인 */}
      <BudgetCard trip={trip} />
      {/* 지갑 현금 — ATM 인출 − 현금 경비 */}
      <WalletCard trip={trip} />
      {/* 카드 결제는 이용내역 엑셀로 한 번에 — 매번 손으로 안 적게 */}
      <TravelWalletImport trip={trip} />

      {receiptOpen && (
        <ReceiptDialog
          open
          onOpenChange={setReceiptOpen}
          trip={trip}
          catLabel={(c) => catOf(c)?.label ?? "기타"}
          rates={rates}
          people={people}
        />
      )}

      {/* 합계 — 통화별 */}
      <section aria-label="경비 합계" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
        <div className="flex items-baseline justify-between">
          <div className="text-micro font-semibold text-[var(--color-text-3)]">총 지출</div>
          {totals.length > 0 && (
            <div className="flex items-baseline gap-3">
              {/* 표 계산앱(Numbers·엑셀)으로 — iPhone 은 공유 시트(파일에 저장·카톡), 그 외는 다운로드 */}
              <button
                type="button"
                onClick={() => setReceiptOpen(true)}
                className="pressable tap-target tap-text text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
              >
                영수증
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="pressable tap-target tap-text text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
              >
                CSV
              </button>
              <button
                type="button"
                onClick={shareSummary}
                className="pressable tap-target tap-text text-micro text-[var(--color-cyan)]"
              >
                정산 공유
              </button>
            </div>
          )}
        </div>
        {totals.length === 0 ? (
          <div className="mt-1 text-body-s text-[var(--color-text-3)]">아직 기록이 없어</div>
        ) : (
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {totals.map(([cur, sum]) => (
              <span key={cur} className="text-heading font-bold tabular-nums">
                {formatMoney(sum, cur)}
              </span>
            ))}
          </div>
        )}
        {cashTotals.length > 0 && (
          <div className="mt-1 flex items-center gap-1 text-caption text-[var(--color-text-3)] tabular-nums">
            <Banknote aria-hidden className="w-3.5 h-3.5" />
            그중 현금 {cashTotals.map(([c, v]) => formatMoney(v, c)).join(" · ")}
          </div>
        )}
        {krw != null && (
          <div className="mt-0.5 text-caption text-[var(--color-text-3)] tabular-nums">
            ≈ {formatMoney(krw, "KRW")}
            {people > 1 && <> · 1인당 ≈ {formatMoney(Math.round(krw / people), "KRW")}</>}
            <span className="text-[var(--color-text-4)]"> · 최근 환율 기준</span>
          </div>
        )}
        {totals.length > 0 && (
          <div className="mt-2 flex items-center gap-2 text-caption text-[var(--color-text-3)]">
            {/* 나눠 내기 — 인원 수는 기기에 여행별로 저장 */}
            <span>나눠 내기</span>
            <button
              type="button"
              onClick={() => setPeople(Math.max(1, people - 1))}
              aria-label="인원 줄이기"
              className="pressable tap-target w-7 h-7 rounded-full border border-[var(--color-line-2)]"
            >
              <Minus aria-hidden className="w-3.5 h-3.5 mx-auto" />
            </button>
            <span className="tabular-nums text-[var(--color-text)] min-w-[2.5rem] text-center">{people}명</span>
            <button
              type="button"
              onClick={() => setPeople(Math.min(20, people + 1))}
              aria-label="인원 늘리기"
              className="pressable tap-target w-7 h-7 rounded-full border border-[var(--color-line-2)]"
            >
              <Plus aria-hidden className="w-3.5 h-3.5 mx-auto" />
            </button>
            {people > 1 && (
              <span className="tabular-nums text-[var(--color-text)]">
                1인당 {totals.map(([c, s]) => formatMoney(s / people, c)).join(" · ")}
              </span>
            )}
          </div>
        )}
        {weekly && (
          <div className="mt-3" role="group" aria-label="주차별 지출">
            <div className="flex items-end gap-1.5 h-14">
              {weekly.weeks.map((v, i) => (
                <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                  <span
                    aria-hidden
                    className={cn(
                      "w-full rounded-t-[var(--radius-xs)]",
                      i === weekly.thisWeek ? "bg-[var(--color-cyan)]" : "bg-[var(--color-line-2)]",
                    )}
                    style={{ height: `${Math.max(v > 0 ? 6 : 2, (v / weekly.max) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1 flex gap-1.5">
              {weekly.weeks.map((v, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex-1 min-w-0 text-center text-micro tabular-nums truncate",
                    i === weekly.thisWeek ? "text-[var(--color-text)]" : "text-[var(--color-text-3)]",
                  )}
                >
                  <div>{i + 1}주</div>
                  <div className="sr-only">{formatMoney(v, weekly.main)}</div>
                  <div aria-hidden>{v > 0 ? compactAmount(v) : "–"}</div>
                </div>
              ))}
            </div>
            {weekly.perDay != null && (
              <div className="mt-2 text-caption text-[var(--color-text-3)] tabular-nums">
                하루 평균 <b className="text-[var(--color-text)]">{formatMoney(Math.round(weekly.perDay), weekly.main)}</b>
                {" "}· {weekly.daysSoFar}일 기준{weekly.stay > 0 && " · 숙소 빼고"}
              </div>
            )}
            {trend && (
              <div className="mt-1 text-caption text-[var(--color-text-3)] tabular-nums">
                {Math.abs(trend.pct) < 5 ? (
                  `최근 ${trend.days}일, 그 전 ${trend.days}일과 비슷하게 썼어`
                ) : (
                  <>
                    최근 {trend.days}일, 그 전 {trend.days}일{trend.pct >= 100 ? "의" : "보다"}{" "}
                    <b className={trend.pct > 0 ? "text-[var(--color-amber)]" : "text-[var(--color-cyan)]"}>
                      {trend.pct >= 100 ? `${(trend.pct / 100 + 1).toFixed(1)}배를` : `${Math.round(Math.abs(trend.pct))}% ${trend.pct > 0 ? "더" : "덜"}`}
                    </b>{" "}
                    썼어
                    {trend.category && ` — 주로 ${catOf(trend.category)?.label ?? "기타"}`}
                  </>
                )}
              </div>
            )}
          </div>
        )}
        {breakdown.length > 1 && (
          <div className="mt-3">
            <div className="flex h-2 rounded-full overflow-hidden" aria-hidden>
              {breakdown.map((b) => (
                <span key={b.value} style={{ width: `${b.pct}%`, background: b.color }} />
              ))}
            </div>
            {/* 범례 = 분류 필터 (누르면 아래 목록이 그 분류만) */}
            <div className="mt-2 -mx-1 flex flex-wrap gap-1 text-micro text-[var(--color-text-3)]" role="group" aria-label="분류로 걸러 보기">
              {breakdown.map((b) => {
                const on = catFilter === b.value;
                return (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => setCatFilter(on ? null : b.value)}
                    aria-pressed={on}
                    className={cn(
                      "pressable tap-target inline-flex items-center gap-1 h-8 px-2 rounded-full border",
                      on ? "border-[var(--color-cyan)] text-[var(--color-text)]" : "border-transparent",
                    )}
                  >
                    <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: b.color }} />
                    {b.label}{b.pct > 0 && ` ${Math.max(1, Math.round(b.pct))}%`}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {trip.days.length >= 7 && tripMain && (
        <ExpenseCalendar
          days={trip.days}
          expenses={trip.expenses}
          currency={tripMain}
          todayIdx={todayIdx}
          selected={dayFilter}
          onSelect={onSelectDay}
        />
      )}

      {(trip.expenses.length >= 20 || !!memoQ) && (
        <input
          type="search"
          value={memoQ}
          onChange={(e) => setMemoQ(e.target.value)}
          placeholder="메모·금액으로 찾기"
          aria-label="경비 메모 검색"
          enterKeyHint="search"
          className="h-10 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-body-s outline-none focus:border-[var(--color-cyan)]"
        />
      )}

      {filtering && (
        <div data-find="expense-filter" className="scroll-mt-32 scroll-mb-24 px-2 flex items-center justify-between rounded-[var(--radius-sm)] text-caption text-[var(--color-text-3)]">
          <span>
            {[dayFilter && formatDayMarker(`${dayFilter}T00:00:00Z`), catFilter && catOf(catFilter)?.label, memoKey && `"${memoQ.trim()}"`].filter(Boolean).join(" · ")}
            {byDate.length === 0 ? " — 없음" : " ·"}{" "}
            <span className="tabular-nums text-[var(--color-text)]">
              {totalsByCurrency(byDate.flatMap(([, l]) => l)).map(([c, s]) => formatMoney(s, c)).join(" · ")}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setCatFilter(null);
              setDayFilter(null);
              setMemoQ("");
            }}
            className="pressable tap-target px-2 h-8 text-[var(--color-cyan)]"
          >
            전체 보기
          </button>
        </div>
      )}

      {/* 날짜별 목록 (최근 날짜 먼저) — memo: 금액 타이핑마다 수십 줄이 다시 그려지지 않게 */}
      <ExpenseGroups
        groups={visibleGroups}
        start={startIso}
        editingId={editingId}
        onEdit={onEditRow}
        onDelete={onDeleteRow}
      />
      {!showAllDates && !filtering && byDate.length > RECENT_DATES && (
        <button
          type="button"
          onClick={() => setShowAllDates(true)}
          className="pressable h-11 rounded-[var(--radius-md)] border border-dashed border-[var(--color-line-2)] text-caption text-[var(--color-text-2)]"
        >
          이전 {byDate.length - RECENT_DATES}일 더 보기
        </button>
      )}
    </div>
  );
}

// 탭을 떠날 때 잰 날짜별 높이 — 메모가 두 줄인 기록이 있으면 어림값과 달라서, 돌아왔을 때 보던 곳에서 어긋났음
const sectionHeights = new Map<string, number>();

const ExpenseGroups = memo(function ExpenseGroups({
  groups,
  start,
  editingId,
  onEdit,
  onDelete,
}: {
  groups: [string, Expense[]][];
  /** 여행 시작일 — 그 전 날짜엔 '출발 전' */
  start: string;
  editingId: number | null;
  onEdit: (e: Expense) => void;
  onDelete: (id: number, label: string) => void;
}) {
  const sections = useRef(new Map<string, HTMLElement>());
  useLayoutEffect(() => {
    const now = sections.current;
    return () => now.forEach((el, key) => sectionHeights.set(key, el.offsetHeight));
  }, []);
  return (
    <>
      {groups.map(([date, list]) => (
        <section
          key={date}
          aria-label={`${formatDayMarker(`${date}T00:00:00Z`)} 경비`}
          // 화면 밖 날짜는 그리지 않음 (한 달이면 150줄) — 한 줄 약 52px
          className="[content-visibility:auto]"
          ref={(el) => {
            const key = `${date}:${list.length}`;
            if (el) sections.current.set(key, el);
            return () => void sections.current.delete(key);
          }}
          style={{ containIntrinsicHeight: `auto ${sectionHeights.get(`${date}:${list.length}`) ?? 18 + list.length * 52}px` }}
        >
          <div className="flex items-baseline justify-between mb-1.5">
            <h3 className="text-caption font-semibold text-[var(--color-text-3)] font-mono">
              {date < start && "출발 전 · "}
              {formatDayMarker(`${date}T00:00:00Z`)}
            </h3>
            <span className="text-micro text-[var(--color-text-3)] tabular-nums">
              {totalsByCurrency(list).map(([c, s]) => formatMoney(s, c)).join(" · ")}
            </span>
          </div>
          <ul className="space-y-1.5">
            {list.map((e) => {
              const c = catOf(e.category);
              const label = `${e.memo ?? c?.label ?? "경비"} ${formatMoney(e.amount, e.currency)}`;
              return (
                <li key={e.id} data-expense={e.id}>
                  <SwipeRow
                    className="rounded-[var(--radius-md)]"
                    overlap={12}
                    actions={
                      <button
                        type="button"
                        onClick={() => onDelete(e.id, label)}
                        aria-label={`${label} 삭제`}
                        className="pressable w-full h-full flex items-center justify-center bg-[var(--color-danger)] text-[var(--color-app)] text-caption font-semibold"
                      >
                        삭제
                      </button>
                    }
                  >
                    <button
                      type="button"
                      onClick={() => onEdit(e)}
                      aria-label={`${label} 수정`}
                      className={cn(
                        "pressable w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border",
                        editingId === e.id ? "border-[var(--color-cyan)]" : "border-[var(--color-line)]",
                      )}
                    >
                      <span aria-hidden className="w-6 flex justify-center text-[var(--color-text-3)]">
                        {c ? <c.Icon className="w-4 h-4" /> : <Ellipsis className="w-4 h-4" />}
                      </span>
                      {/* 메모 자리가 6rem 도 안 되면 금액이 아랫줄로 */}
                      <span className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="flex-[1_1_6rem] min-w-0 line-clamp-2 leading-snug text-body-s">
                          {e.memo ?? c?.label ?? "경비"}
                        </span>
                        <span className="ml-auto shrink-0 flex items-center gap-2">
                          {e.cash && <Banknote aria-label="현금" className="w-3.5 h-3.5 text-[var(--color-text-3)]" />}
                          <span className="font-semibold tabular-nums">{formatMoney(e.amount, e.currency)}</span>
                        </span>
                      </span>
                    </button>
                  </SwipeRow>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
});
