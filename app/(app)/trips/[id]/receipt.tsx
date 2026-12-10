"use client";

// 경비 영수증 — 여행 경비를 종이 영수증처럼 한 장으로. 재미 + 캡처해서 공유.
// 테마와 무관하게 늘 흰 종이 (스크린샷이 영수증처럼 보이게).
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { cashSpent, formatMoney, totalsByCurrency } from "@/lib/money";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";

type Expense = TripDetail["expenses"][number];

// 내역이 이보다 많으면 (한 달 살기) 날짜별 합계로 시작
const LONG = 40;

const Rule = () => <div aria-hidden className="my-2 border-t border-dashed border-black/40" />;

function Row({ left, right, bold }: { left: string; right: string; bold?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", bold && "font-bold")}>
      <span className="min-w-0 truncate">{left}</span>
      <span className="shrink-0 tabular-nums">{right}</span>
    </div>
  );
}

export function ReceiptDialog({
  open,
  onOpenChange,
  trip,
  catLabel,
  krwTotal,
  people,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  trip: TripDetail;
  catLabel: (category: string | null) => string;
  /** 환율이 있으면 원화 환산 합계 */
  krwTotal: number | null;
  people: number;
}) {
  const [detail, setDetail] = useState(trip.expenses.length <= LONG);
  const sorted = [...trip.expenses].sort((a, b) => a.spentOn.localeCompare(b.spentOn) || a.id - b.id);
  const byDate = new Map<string, Expense[]>();
  for (const e of sorted) {
    const k = e.spentOn.slice(0, 10);
    byDate.set(k, [...(byDate.get(k) ?? []), e]);
  }
  const totals = totalsByCurrency(trip.expenses);
  const main = totals[0]?.[0];
  const mainList = trip.expenses.filter((e) => e.currency === main);
  const byCat = new Map<string, number>();
  for (const e of mainList) byCat.set(catLabel(e.category), (byCat.get(catLabel(e.category)) ?? 0) + e.amount);
  const cash = main ? cashSpent(trip.expenses, main) : 0;
  const biggest = mainList.reduce<Expense | null>((m, e) => (!m || e.amount > m.amount ? e : m), null);
  const sumOf = (list: Expense[]) =>
    totalsByCurrency(list)
      .map(([c, v]) => formatMoney(v, c))
      .join(" + ");

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/70" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[61] overflow-y-auto px-5 py-[max(env(safe-area-inset-top),24px)] flex flex-col items-center gap-3"
          onClick={(e) => e.target === e.currentTarget && onOpenChange(false)}
        >
          <div className="flex gap-2">
            {trip.expenses.length > 0 && (
              <button
                type="button"
                onClick={() => setDetail((v) => !v)}
                className="pressable tap-target h-9 px-3.5 rounded-full bg-white/15 text-white text-caption font-semibold"
              >
                {detail ? "날짜별 합계로" : "전체 내역으로"}
              </button>
            )}
            <Dialog.Close className="pressable tap-target h-9 px-3.5 rounded-full bg-white/15 text-white text-caption font-semibold">
              닫기
            </Dialog.Close>
          </div>

          {/* 종이 — 위아래 톱니 */}
          <div
            className="w-full max-w-[340px] shrink-0 bg-[#fbfaf5] text-[#1c1c1c] font-mono text-[12px] leading-[1.55] px-5 py-7"
            style={{
              mask: "conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom/12px 51% repeat-x, conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top/12px 51% repeat-x",
            }}
          >
            <Dialog.Title className="text-center text-[15px] font-bold tracking-[0.3em]">GOTRIP</Dialog.Title>
            <div className="text-center font-bold mt-1 break-words">{trip.title}</div>
            <div className="text-center tabular-nums">
              {formatDayMarker(trip.startDate)} – {formatDayMarker(trip.endDate)} · {trip.days.length}일
            </div>
            <Rule />
            {trip.expenses.length === 0 && <div className="text-center py-3">아직 기록이 없어</div>}
            {[...byDate].map(([date, list]) =>
              detail ? (
                <div key={date} className="mb-1.5">
                  <div className="font-bold tabular-nums">{formatDayMarker(`${date}T00:00:00Z`)}</div>
                  {list.map((e) => (
                    <Row
                      key={e.id}
                      left={` ${e.memo?.trim() || catLabel(e.category)}${e.cash ? " [현금]" : ""}`}
                      right={formatMoney(e.amount, e.currency)}
                    />
                  ))}
                </div>
              ) : (
                <Row key={date} left={`${formatDayMarker(`${date}T00:00:00Z`)} · ${list.length}건`} right={sumOf(list)} />
              ),
            )}
            {main && (
              <>
                <Rule />
                {[...byCat]
                  .sort((a, b) => b[1] - a[1])
                  .map(([label, v]) => (
                    <Row key={label} left={label} right={formatMoney(v, main)} />
                  ))}
                <Rule />
                {totals.map(([c, v], i) => (
                  <div key={c} className="text-[15px]">
                    <Row left={i === 0 ? "합계" : ""} right={formatMoney(v, c)} bold />
                  </div>
                ))}
                {krwTotal != null && (totals.length > 1 || main !== "KRW") && (
                  <Row left="원화로 약" right={formatMoney(Math.round(krwTotal), "KRW")} />
                )}
                {cash > 0 && <Row left="  현금" right={formatMoney(cash, main)} />}
                {cash > 0 && <Row left="  카드" right={formatMoney(totals[0][1] - cash, main)} />}
                <Row left="하루 평균" right={formatMoney(Math.round(totals[0][1] / trip.days.length), main)} />
                {people > 1 && <Row left={`1인당 (${people}명)`} right={formatMoney(Math.round(totals[0][1] / people), main)} />}
                {biggest && (
                  <Row left={`가장 큰 지출 · ${biggest.memo?.trim() || catLabel(biggest.category)}`} right={formatMoney(biggest.amount, main)} />
                )}
              </>
            )}
            <Rule />
            <div className="text-center">
              총 {trip.expenses.length}건 · {byDate.size}일 기록
            </div>
            <div className="text-center mt-0.5">잘 다녀왔어. 또 가자!</div>
            {/* 바코드 흉내 */}
            <div
              aria-hidden
              className="mt-3 mx-auto h-9 w-4/5"
              style={{
                background:
                  "repeating-linear-gradient(90deg, #1c1c1c 0 2px, #0000 2px 5px, #1c1c1c 5px 6px, #0000 6px 8px, #1c1c1c 8px 11px, #0000 11px 13px)",
              }}
            />
            <div className="text-center text-[10px] tracking-[0.25em] mt-1 tabular-nums">
              {String(trip.id).padStart(4, "0")} {trip.startDate.slice(0, 10).replaceAll("-", "")}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
