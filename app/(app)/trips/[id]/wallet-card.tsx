"use client";

// 지갑 현금 — 일본처럼 현금을 많이 쓰는 곳에서 "지갑에 얼마 남았지? ATM 가야 하나?".
// ATM 인출·환전한 금액을 더해 두면, 현금으로 기록한 경비를 빼서 남은 현금을 보여 줌.
// '맞추기' = 지갑을 세어 본 실제 금액으로 보정 (기록 빠뜨린 현금 지출이 있어도 바로잡기).
import { formToTop } from "@/lib/reveal";
import { memo, useState } from "react";
import { Banknote } from "lucide-react";
import { useUpdateTripWallet, type TripDetail } from "@/lib/hooks/use-trip-data";
import { cashPerDay, cashSpent, defaultCurrency, formatMoney } from "@/lib/money";
import { useTripLocalDate } from "@/lib/hooks/use-trip-local-date";
import { chipClass } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useToast } from "@/lib/toast";

export const WalletCard = memo(function WalletCard({ trip }: { trip: TripDetail }) {
  const update = useUpdateTripWallet(trip.id);
  const { show } = useToast();
  const cur = defaultCurrency(trip.timezone);
  const [mode, setMode] = useState<"add" | "set" | null>(null);
  const [amount, setAmount] = useState("");
  const today = useTripLocalDate(trip.timezone);
  if (cur === "KRW") return null; // 국내 여행엔 의미 없음

  const spent = cashSpent(trip.expenses, cur);
  const cashIn = trip.walletCashIn ?? null;
  const left = cashIn == null ? null : cashIn - spent;
  // 남은 여행 날보다 넉넉하면 굳이 말하지 않음
  const end = trip.endDate.slice(0, 10);
  const perDay = today <= end ? cashPerDay(trip.expenses, cur, { start: trip.startDate, today }) : null;
  const tripLeft = (Date.parse(end) - Date.parse(today)) / 86_400_000 + 1;
  const lasts = left != null && left >= 0 && perDay ? Math.floor(left / perDay) : null;
  const daysLeft = lasts != null && lasts < tripLeft ? lasts : null;

  function save() {
    const n = Number(amount.replace(/,/g, ""));
    if (!(n >= 0) || amount === "") return;
    // 둘 다 '넣은 누계' 절대값으로 저장 — set 은 지금 지갑 금액 + 이미 쓴 현금
    const prev = cashIn;
    update.mutate(mode === "add" ? (cashIn ?? 0) + n : n + spent);
    // 잘못 친 금액(0 하나 더)도 바로 되돌리기
    show({
      variant: "success",
      title: mode === "add" ? `지갑에 ${formatMoney(n, cur)} 넣었어` : `지갑을 ${formatMoney(n, cur)}로 맞췄어`,
      action: { label: "되돌리기", onClick: () => update.mutate(prev) },
    });
    setMode(null);
    setAmount("");
  }

  if (mode) {
    return (
      <form
        ref={formToTop}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        aria-label={mode === "add" ? "지갑에 현금 넣기" : "지갑 현금 맞추기"}
        className="scroll-mt-[calc(env(safe-area-inset-top)+12px)] md:scroll-mt-28 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5 flex flex-col gap-2"
      >
        <div className="text-micro font-semibold text-[var(--color-text-3)]">
          {mode === "add" ? "ATM 인출·환전한 금액" : "지금 지갑에 있는 현금 (세어 보고)"}
        </div>
        <div className="flex gap-2">
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
            inputMode="numeric"
            enterKeyHint="done"
            placeholder={cur === "JPY" ? "예: 30000" : "금액"}
            aria-label={`금액 (${cur})`}
            autoFocus
            className="flex-1 min-w-0 h-11 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] font-bold tabular-nums outline-none focus:border-[var(--color-cyan)]"
          />
          <button
            type="submit"
            disabled={amount === ""}
            className="pressable shrink-0 h-11 px-4 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] font-semibold disabled:opacity-40"
          >
            {mode === "add" ? "더하기" : "맞추기"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode(null);
              setAmount("");
            }}
            className="pressable shrink-0 h-11 px-3 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-caption"
          >
            취소
          </button>
        </div>
        {/* 편의점 ATM 은 만 엔 단위로 뽑는 게 보통 — 한 번 탭으로 */}
        {mode === "add" && cur === "JPY" && (
          <div className="flex flex-wrap gap-1.5">
            {[10000, 20000, 30000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setAmount(String(v))}
                aria-pressed={amount === String(v)}
                className={chipClass(amount === String(v))}
              >
                {formatMoney(v, cur)}
              </button>
            ))}
          </div>
        )}
      </form>
    );
  }

  if (left == null) {
    return (
      <button
        type="button"
        onClick={() => setMode("add")}
        className="pressable tap-target self-start text-caption text-[var(--color-cyan)]"
      >
        + 지갑 현금 관리 (ATM·환전 기록)
      </button>
    );
  }

  return (
    <section
      aria-label="지갑 현금"
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[var(--radius-lg)] border border-[var(--color-line)] px-3.5 py-3"
    >
      <Banknote aria-hidden className="w-5 h-5 shrink-0 text-[var(--color-ok)]" />
      {/* 금액은 안 꺾이고, 버튼과 한 줄에 못 들어가면(320px) 버튼 묶음이 아래 줄로 */}
      <div className="flex-1 min-w-fit">
        <div className="text-micro font-semibold text-[var(--color-text-3)]">지갑 현금</div>
        <div className={cn("text-title font-bold tabular-nums whitespace-nowrap", left < 0 && "text-[var(--color-danger)]")}>
          {formatMoney(Math.round(left), cur)}
        </div>
      </div>
      <div className="ml-auto shrink-0 flex items-center gap-3">
      <button
        type="button"
        onClick={() => setMode("add")}
        className="pressable shrink-0 h-9 px-3 rounded-full bg-[var(--color-elevated)] border border-[var(--color-line-2)] text-caption font-semibold"
      >
        + 인출
      </button>
      <button
        type="button"
        onClick={() => setMode("set")}
        className="pressable tap-target tap-text shrink-0 text-micro text-[var(--color-text-3)]"
      >
        맞추기
      </button>
      </div>
      {/* 안내는 버튼 옆 좁은 칸에서 두세 줄로 꺾이지 않게 아래 한 줄로 */}
      {left < 0 ? (
        <p className="basis-full text-micro text-[var(--color-danger)]">넣은 것보다 더 썼어 — 지갑을 세어 보고 맞추기</p>
      ) : (
        daysLeft != null && (
          <p className={cn("basis-full text-micro tabular-nums", daysLeft <= 2 ? "text-[var(--color-amber)]" : "text-[var(--color-text-3)]")}>
            요즘 하루 {formatMoney(Math.round(perDay!), cur)}꼴 — {daysLeft <= 2 ? "곧 떨어져, ATM 들르기" : `약 ${daysLeft}일치`}
          </p>
        )
      )}
    </section>
  );
});
