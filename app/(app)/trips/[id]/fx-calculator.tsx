"use client";

// 회화·생활 정보 시트의 계산기 — 환율, 할인 스티커, 용량 비교, 교통 패스 본전.
import { useRef, useState } from "react";
import { ArrowLeftRight, ChevronDown, Volume2 } from "lucide-react";
import { chipClass } from "@/components/ui";
import { cleanAmount, parseAmount } from "@/lib/amount-input";
import { rateUnit } from "@/lib/fx";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { readYen } from "@/lib/ja-phrase";
import { formatMoney } from "@/lib/money";
import { compareOffers, discounted, JP_DISCOUNTS, passBreakEven } from "@/lib/shop-math";
import { cn } from "@/lib/utils";
import { AmountHelpers } from "./amount-helpers";

// 환율 계산기 — 가게 앞에서 "이거 원화로 얼마지". 최근 환율(/api/fx, 오프라인이면 마지막 값).
const QUICK: Record<string, number[]> = {
  JPY: [100, 500, 1000, 3000, 5000, 10000],
  TWD: [50, 100, 300, 500, 1000],
  THB: [50, 100, 300, 500, 1000],
  VND: [20000, 50000, 100000, 200000, 500000],
};

export function FxCalculator({ currency, onSpeak }: { currency: string; onSpeak?: (local: string) => void }) {
  const rates = useKrwRates([currency]);
  const rate = rates?.[currency];
  const [amount, setAmount] = useState("");
  const [toKrw, setToKrw] = useState(true);
  // 할인 스티커 — 누른 만큼 뺀 값을 결과에
  const [off, setOff] = useState(0);
  const typed = parseAmount(amount);
  const jpy = toKrw && currency === "JPY";
  const n = jpy && off > 0 && typed > 0 ? discounted(typed, off) : typed;
  const inputRef = useRef<HTMLInputElement>(null);
  const result = rate && n > 0 ? (toKrw ? n * rate : n / rate) : null;
  const from = toKrw ? currency : "KRW";
  const to = toKrw ? "KRW" : currency;
  const yen = from === "JPY" ? readYen(n) : null;
  return (
    <div className="flex flex-col gap-3 pb-4">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          value={amount}
          onChange={(e) => setAmount(cleanAmount(e.target.value))}
          inputMode="numeric"
          enterKeyHint="done"
          placeholder={`금액 (${from})`}
          aria-label={`금액 (${from})`}
          className="flex-1 min-w-0 h-12 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-title font-bold tabular-nums outline-none focus:border-[var(--color-cyan)]"
        />
        <button
          type="button"
          onClick={() => {
            setToKrw((v) => !v);
            setAmount("");
            setOff(0);
          }}
          aria-label={`방향 바꾸기 (지금 ${from} → ${to})`}
          className="pressable shrink-0 inline-flex items-center gap-1 h-12 px-3 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-caption font-semibold"
        >
          {from}
          <ArrowLeftRight aria-hidden className="w-4 h-4 text-[var(--color-cyan)]" />
          {to}
        </button>
      </div>
      <AmountHelpers amount={amount} currency={from} onChange={setAmount} inputRef={inputRef} />
      {jpy && typed > 0 && (
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="할인 스티커">
          {JP_DISCOUNTS.map((d) => (
            <button
              key={d.off}
              type="button"
              aria-pressed={off === d.off}
              aria-label={`${d.label} — ${d.off}% 할인`}
              onClick={() => setOff(off === d.off ? 0 : d.off)}
              className={cn(chipClass(off === d.off), "px-0 text-center whitespace-nowrap")}
            >
              <span lang="ja">{d.label}</span> <span className="opacity-60 tabular-nums">-{d.off}%</span>
            </button>
          ))}
        </div>
      )}
      <div
        aria-live="polite"
        className="min-h-14 px-3 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]"
      >
        {n !== typed && typed > 0 && (
          <span className="block text-body-s tabular-nums">
            <s className="text-[var(--color-text-3)]">{formatMoney(typed, currency)}</s> <b>{formatMoney(n, currency)}</b>
          </span>
        )}
        {rate == null ? (
          <span className="text-caption text-[var(--color-text-3)]">{rates ? "환율을 못 불러왔어" : "환율 불러오는 중…"}</span>
        ) : result != null ? (
          <span className="text-display font-bold tabular-nums">{formatMoney(result, to)}</span>
        ) : (
          <span className="text-caption text-[var(--color-text-3)]">
            {formatMoney(rateUnit(rate), currency)} ≈ {formatMoney(rate * rateUnit(rate), "KRW")} · 최근 환율 기준
          </span>
        )}
      </div>
      {/* 계산대에서 들리는 금액 — 숫자를 눌러 두고 귀로 맞춰 보기 */}
      {yen && (
        <button
          type="button"
          disabled={!onSpeak}
          onClick={() => onSpeak?.(`${n}円`)}
          className="pressable flex items-center gap-2 min-h-11 px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-line)] text-left"
        >
          <Volume2 aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
          <span className="text-caption text-[var(--color-text-3)] shrink-0">이렇게 들려</span>
          <span className="min-w-0 text-body-s font-semibold">{yen}</span>
        </button>
      )}
      {toKrw && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="자주 보는 금액">
          {(QUICK[currency] ?? []).map((v) => (
            <button key={v} type="button" onClick={() => setAmount(String(v))} className={chipClass(String(v) === amount)}>
              {formatMoney(v, currency)}
            </button>
          ))}
        </div>
      )}
      {toKrw && <UnitCompare currency={currency} />}
      {toKrw && <PassMath currency={currency} />}
    </div>
  );
}

// 어느 쪽이 쌀까 — 용량이 다른 두 물건을 100g(ml)당 값으로. 세제·쌀·고기처럼 한 달 쓸 걸 고를 때.
function UnitCompare({ currency }: { currency: string }) {
  const [v, setV] = useState({ p0: "", s0: "", c0: "", p1: "", s1: "", c1: "" });
  // 묶음 개수는 비우면 1개
  const size = (s: string, c: string) => parseAmount(s) * (c ? parseAmount(c) : 1);
  const res = compareOffers({ price: parseAmount(v.p0), size: size(v.s0, v.c0) }, { price: parseAmount(v.p1), size: size(v.s1, v.c1) });
  const field = (k: keyof typeof v, label: string, ph: string) => <NumField value={v[k]} onChange={(x) => setV({ ...v, [k]: x })} label={label} placeholder={ph} />;
  return (
    <Fold title="어느 쪽이 쌀까 — 용량 비교">
      <div className="px-3 pb-3 flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          {([0, 1] as const).map((i) => {
            const win = res?.cheaper === i;
            const name = i === 0 ? "가" : "나";
            return (
              <div key={i} className={cn("p-2 rounded-[var(--radius-md)] border flex flex-col gap-1.5", win ? "border-[var(--color-cyan)]" : "border-[var(--color-line)]")}>
                <span className={cn("text-caption font-semibold", win ? "text-[var(--color-cyan)]" : "text-[var(--color-text-3)]")}>{name}</span>
                {field(i === 0 ? "p0" : "p1", `${name} 가격`, `가격 (${currency})`)}
                {field(i === 0 ? "s0" : "s1", `${name} 용량`, "용량 (g·ml)")}
                {field(i === 0 ? "c0" : "c1", `${name} 묶음 개수`, "묶음 (1개)")}
                <span className="text-micro tabular-nums text-[var(--color-text-3)]">
                  {res ? `100g당 ${res.per100[i].toLocaleString("ko-KR", { maximumFractionDigits: 1 })} ${currency}` : "\u00a0"}
                </span>
              </div>
            );
          })}
        </div>
        <p aria-live="polite" className="text-body-s font-semibold">
          {res ? (
            res.cheaper == null ? "거의 똑같아" : `${res.cheaper === 0 ? "가" : "나"} 쪽이 ${res.pct}% 싸`
          ) : (
            <span className="font-normal text-caption text-[var(--color-text-3)]">양쪽 가격과 용량을 넣어 줘</span>
          )}
        </p>
      </div>
    </Fold>
  );
}

// 1일권 살까 — 오늘 몇 번 탈지 떠올려 보고 바로 정하게. 며칠짜리·한 달 정기권도 하루 몇 번꼴로.
function PassMath({ currency }: { currency: string }) {
  const [price, setPrice] = useState("");
  const [fare, setFare] = useState("");
  const [days, setDays] = useState("");
  const n = days ? parseAmount(days) : 1;
  const res = passBreakEven(parseAmount(price), parseAmount(fare), n);
  return (
    <Fold title="1일권 살까 — 교통 패스 본전">
      <div className="px-3 pb-3 flex flex-col gap-2">
        <div className="grid grid-cols-3 gap-1.5">
          <NumField value={price} onChange={setPrice} label="패스 가격" placeholder="패스 값" />
          <NumField value={fare} onChange={setFare} label="한 번 타는 요금" placeholder="1회 요금" />
          <NumField value={days} onChange={setDays} label="며칠짜리" placeholder="며칠 (1)" />
        </div>
        <p aria-live="polite" className="text-body-s font-semibold tabular-nums">
          {res ? (
            <>
              {res.rides}번 타면 본전{n > 1 && ` — 하루 ${res.perDay}번꼴`}
              <span className="block font-normal text-caption text-[var(--color-text-3)]">
                {res.rides - 1 > 0 ? `${res.rides - 1}번까지는 그냥 내는 게 싸 (${formatMoney(parseAmount(fare) * (res.rides - 1), currency)})` : "한 번만 타도 이득이야"}
              </span>
            </>
          ) : (
            <span className="font-normal text-caption text-[var(--color-text-3)]">패스 값과 보통 한 번 타는 요금을 넣어 줘</span>
          )}
        </p>
      </div>
    </Fold>
  );
}

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-[var(--radius-md)] border border-[var(--color-line)]">
      <summary className="pressable list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center justify-between min-h-11 px-3 text-body-s font-semibold">
        {title}
        <ChevronDown aria-hidden className="w-4 h-4 text-[var(--color-text-3)] transition-transform group-open:rotate-180" />
      </summary>
      {children}
    </details>
  );
}

function NumField({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(cleanAmount(e.target.value))}
      inputMode="decimal"
      enterKeyHint="done"
      placeholder={placeholder}
      aria-label={label}
      className="w-full min-w-0 h-11 px-3 rounded-[var(--radius-sm)] bg-[var(--color-app)] border border-[var(--color-line)] text-[16px] tabular-nums outline-none focus:border-[var(--color-cyan)] placeholder:text-[var(--color-text-4)]"
    />
  );
}
