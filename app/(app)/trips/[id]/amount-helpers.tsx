"use client";

// 금액 칸 아래 도우미 — 더하기(영수증 여러 장)·일본 소비세(세전 가격표). 숫자 키패드엔 + 가 없어서 버튼으로.
import { useState } from "react";
import { Plus } from "lucide-react";
import { chipClass } from "@/components/ui";
import { parseAmount, withTax } from "@/lib/amount-input";
import { cn } from "@/lib/utils";

const TAX = [
  { rate: 10, label: "세금 10%", hint: "일반 물건·외식" },
  { rate: 8, label: "8% 식품", hint: "식료품·포장 음식" },
];

export function AmountHelpers({
  amount,
  currency,
  onChange,
  inputRef,
  keepRow = false,
}: {
  amount: string;
  currency: string;
  onChange: (v: string) => void;
  /** 누른 뒤에도 키패드가 그대로 떠 있게 */
  inputRef: React.RefObject<HTMLInputElement | null>;
  /** 금액이 없어도 자리를 지킴 — 첫 숫자를 치는 순간 줄이 끼어들어 아래 분류 버튼들이 밀렸음 */
  keepRow?: boolean;
}) {
  // 방금 얹은 세금 — 같은 칩을 다시 누르면 원래 금액으로, 다른 세율은 원래 금액에서 다시 계산
  const [taxed, setTaxed] = useState<{ rate: number; base: string; result: string } | null>(null);
  const value = parseAmount(amount);
  const idle = !(value > 0);
  if (idle && !keepRow) return null;
  const active = taxed && taxed.result === amount ? taxed : null;
  const set = (v: string) => {
    onChange(v);
    inputRef.current?.focus({ preventScroll: true });
  };
  return (
    <div className={cn("flex items-center gap-1.5 transition-opacity", idle && "opacity-45")} role="group" aria-label="금액 계산">
      <button
        type="button"
        disabled={idle}
        // 이미 '1200+' 로 끝나면 그대로
        onClick={() => set(/[+\-×÷]$/.test(amount) ? amount : `${amount}+`)}
        className={cn(chipClass(false), "shrink-0 inline-flex items-center gap-1")}
      >
        <Plus aria-hidden className="w-3.5 h-3.5" />
        더하기
      </button>
      {currency === "JPY" &&
        TAX.map((t) => {
          const on = active?.rate === t.rate;
          return (
            <button
              key={t.rate}
              type="button"
              disabled={idle}
              aria-pressed={on}
              aria-label={`소비세 ${t.rate}% 얹기 (${t.hint})`}
              onClick={() => {
                if (on) {
                  setTaxed(null);
                  set(active.base);
                  return;
                }
                const base = active?.base ?? amount;
                const result = String(withTax(parseAmount(base), t.rate));
                setTaxed({ rate: t.rate, base, result });
                set(result);
              }}
              className={cn(chipClass(on), "shrink-0")}
            >
              {t.label}
            </button>
          );
        })}
    </div>
  );
}
