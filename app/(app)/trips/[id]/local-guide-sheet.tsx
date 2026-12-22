"use client";

// 현지 가이드 시트 — 회화·환율·생활 정보. 콘텐츠(lib/local-guide)와 함께 열 때만 불러옴
// (local-guide.tsx 의 next/dynamic) — 여행 화면 첫 로딩 번들에서 ~10KB(gzip) 덜어냄.
import { useRef, useState } from "react";
import { Ear,
  ArrowLeftRight,
  CalendarDays,
  Hand,
  House,
  Info,
  Phone,
  Pill,
  ShoppingBag,
  Siren,
  Star,
  TrainFront,
  UtensilsCrossed,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { chipClass, DraggableSheet } from "@/components/ui";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { localGuideFor, seasonTipsFor, type GuideIcon, type LocalGuide, type Phrase } from "@/lib/local-guide";
import { AddressScreen } from "./show-address";
import { cleanAmount, parseAmount } from "@/lib/amount-input";
import { AmountHelpers } from "./amount-helpers";
import { PhraseBuilder } from "./phrase-builder";
import { speak as speakText, useCanSpeak } from "@/lib/speak";
import { readYen } from "@/lib/ja-phrase";
import { useTripLocalDate } from "@/lib/hooks/use-trip-local-date";

const ICONS: Record<GuideIcon, LucideIcon> = {
  hand: Hand,
  food: UtensilsCrossed,
  shop: ShoppingBag,
  train: TrainFront,
  home: House,
  health: Pill,
  alert: Siren,
  info: Info,
  ear: Ear,
};

// 시간대만 받아 콘텐츠를 여기서 고름 (카드 쪽은 콘텐츠를 import 하지 않게)
export default function LocalGuideSheetFor({
  timezone,
  months,
  open,
  onOpenChange,
}: {
  timezone: string;
  months: number[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const guide = localGuideFor(timezone);
  const today = useTripLocalDate(timezone);
  if (!guide) return null;
  return <LocalGuideSheet guide={guide} today={today} open={open} onOpenChange={onOpenChange} seasons={seasonTipsFor(timezone, months)} />;
}

function LocalGuideSheet({
  guide,
  today,
  open,
  onOpenChange,
  seasons,
}: {
  guide: LocalGuide;
  /** 여행지 기준 오늘 */
  today: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  seasons: { month: number; text: string }[];
}) {
  const [view, setView] = useState<"talk" | "fx" | "info">("talk");
  const [shown, setShown] = useState<Pick<Phrase, "local" | "reading"> | null>(null);
  const canSpeak = useCanSpeak();
  // 자주 쓰는 문장 ★ — 한 달 살면 매일 쓰는 몇 마디(봉투 괜찮아요 등)를 맨 위로. 이 기기에만 저장.
  const favKey = `guide-favs:${guide.lang}`;
  const [favs, setFavs] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(favKey) ?? "[]");
    } catch {
      return [];
    }
  });
  function toggleFav(p: Phrase) {
    setFavs((prev) => {
      const next = prev.includes(p.local) ? prev.filter((f) => f !== p.local) : [...prev, p.local];
      try {
        localStorage.setItem(favKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }
  const allPhrases = guide.groups.flatMap((g) => g.phrases);
  const favPhrases = favs.map((f) => allPhrases.find((p) => p.local === f)).filter((p) => p != null);
  const sections = [
    ...(favPhrases.length ? [{ title: "자주 쓰는", icon: null, phrases: favPhrases, id: "guide-fav" }] : []),
    ...guide.groups.map((g, i) => ({ ...g, id: `guide-g${i}` })),
  ];

  const speak = (p: Pick<Phrase, "local">) => speakText(p.local, guide.lang);

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`${guide.country} 가이드`}
      srDescription="상황별 현지 회화와 생활 정보"
    >
      {/* 탭·상황 바로가기는 스크롤해도 위에 고정 — pt-4: 붙었을 때 시트 오른쪽 위 닫기(X) 버튼 아래로 내려오게 */}
      <div className="sticky top-0 z-10 -mx-5 px-5 pt-4 pb-3 mb-1 bg-[var(--color-overlay)] flex flex-col gap-2">
        <div role="tablist" aria-label="가이드" className="grid grid-cols-3 gap-1 p-1 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
          {(
            [
              ["talk", "회화"],
              ["fx", "환율"],
              ["info", "생활 정보"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn(
                "pressable h-10 rounded-[var(--radius-sm)] text-body-s font-semibold transition-colors",
                view === v ? "bg-[var(--color-elevated)] text-[var(--color-text)]" : "text-[var(--color-text-3)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "talk" && (
          // 상황별 바로가기 — 50문장 가까이 돼서 스크롤로 찾기 힘듦
          <div className="scroll-fade-x flex gap-1.5 overflow-x-auto [scrollbar-width:none] -mx-1 pl-1" role="group" aria-label="상황 바로가기">
            {guide.groups.map((g, i) => {
              const Icon = ICONS[g.icon];
              return (
                <button
                  key={g.title}
                  type="button"
                  onClick={() =>
                    document.getElementById(`guide-g${i}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className={cn(chipClass(false), "shrink-0 inline-flex items-center gap-1")}
                >
                  <Icon aria-hidden className="w-3.5 h-3.5" />
                  {g.title}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {view === "fx" ? (
        <FxCalculator currency={guide.currency} onSpeak={canSpeak ? (local) => speak({ local }) : undefined} />
      ) : view === "talk" ? (
        <div className="flex flex-col gap-5 pb-4">
          <p className="text-caption text-[var(--color-text-2)]">
            문장을 누르면 화면 가득 크게 — 직원에게 보여줘.
            {canSpeak && " 스피커 버튼은 소리로 들려줘."} 별을 누르면 맨 위에 모아 둬.
          </p>
          {guide.lang === "ja-JP" && <PhraseBuilder today={today} onShow={setShown} onSpeak={canSpeak ? speak : undefined} />}
          {sections.map((g) => {
            const Icon = g.icon ? ICONS[g.icon] : Star;
            return (
              <section key={g.id} id={g.id} aria-label={g.title} className="scroll-mt-32">
                <h3 className="flex items-center gap-1.5 mb-2 text-caption font-semibold text-[var(--color-text-2)]">
                  <Icon aria-hidden className="w-4 h-4" />
                  {g.title}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {g.phrases.map((p) => (
                    <li key={p.local}>
                      <div className="flex items-stretch gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShown(p)}
                        className="pressable flex-1 min-w-0 text-left px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]"
                      >
                        <span className="block text-body-s text-[var(--color-text)]">{p.ko}</span>
                        <span lang={guide.lang} className="block text-body font-semibold">
                          {p.local}
                        </span>
                        <span className="block text-micro text-[var(--color-text-3)]">{p.reading}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFav(p)}
                        aria-pressed={favs.includes(p.local)}
                        aria-label={`'${p.ko}' 자주 쓰는 문장에 ${favs.includes(p.local) ? "빼기" : "넣기"}`}
                        className="pressable shrink-0 w-10 flex items-center justify-center rounded-[var(--radius-md)] text-[var(--color-amber)]"
                      >
                        <Star aria-hidden className={cn("w-4.5 h-4.5", favs.includes(p.local) ? "fill-current" : "opacity-40")} />
                      </button>
                      {canSpeak && (
                        <button
                          type="button"
                          onClick={() => speak(p)}
                          aria-label={`'${p.ko}' ${guide.country} 말로 듣기`}
                          className="pressable shrink-0 w-11 flex items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line)] text-[var(--color-cyan)]"
                        >
                          <Volume2 aria-hidden className="w-5 h-5" />
                        </button>
                      )}
                      </div>
                      {/* 묻는 말이면 바로 할 대답 — 누르면 크게 보여주고 소리로도 */}
                      {p.replies && (
                        <div className="mt-1.5 mb-1 pl-3 flex flex-wrap gap-1.5" role="group" aria-label="대답">
                          {p.replies.map((a) => (
                            <button
                              key={a.local}
                              type="button"
                              onClick={() => setShown(a)}
                              className="pressable px-3 py-1.5 min-h-11 text-left rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-cyan)_40%,var(--color-line))]"
                            >
                              <span className="block text-caption font-semibold">{a.ko}</span>
                              <span className="block text-micro text-[var(--color-text-3)]">{a.reading}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5 pb-4">
          {seasons.length > 0 && (
            <li className="px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-cyan)]/40 bg-[color-mix(in_oklab,var(--color-cyan)_8%,transparent)]">
              <h3 className="flex items-center gap-1.5 text-body-s font-semibold">
                <CalendarDays aria-hidden className="w-4 h-4 text-[var(--color-cyan)]" />
                이 여행 시기 {guide.country}
              </h3>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {seasons.map((t) => (
                  <li key={t.month} className="flex gap-2 text-caption text-[var(--color-text-2)] leading-relaxed">
                    <span className="shrink-0 w-8 font-mono font-semibold text-[var(--color-text)]">{t.month}월</span>
                    <span>{t.text}</span>
                  </li>
                ))}
              </ul>
            </li>
          )}
          {guide.info.map((it) => (
            <li
              key={it.title}
              className="px-3 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]"
            >
              <h3 className="text-body-s font-semibold">{it.title}</h3>
              <p className="mt-1 text-caption text-[var(--color-text-2)] leading-relaxed">{it.body}</p>
              {it.tel && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {it.tel.map((t) => (
                    <a
                      key={t.number}
                      href={`tel:${t.number.replace(/[^\d+]/g, "")}`}
                      className="pressable inline-flex items-center gap-1.5 h-10 px-3 rounded-full bg-[var(--color-elevated)] border border-[var(--color-line-2)] text-caption font-semibold"
                    >
                      <Phone aria-hidden className="w-3.5 h-3.5 text-[var(--color-cyan)]" />
                      {t.label}
                      <span className="font-mono text-[var(--color-text-3)]">{t.number}</span>
                    </a>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <AddressScreen
        open={shown != null}
        onOpenChange={(v) => !v && setShown(null)}
        name={shown?.local ?? ""}
        address={shown?.reading ?? null}
        lang={guide.lang}
        onSpeak={canSpeak && shown ? () => speak(shown) : undefined}
      />
    </DraggableSheet>
  );
}

// 환율 계산기 — 가게 앞에서 "이거 원화로 얼마지". 최근 환율(/api/fx, 오프라인이면 마지막 값).
const QUICK: Record<string, number[]> = {
  JPY: [100, 500, 1000, 3000, 5000, 10000],
  TWD: [50, 100, 300, 500, 1000],
  THB: [50, 100, 300, 500, 1000],
  VND: [20000, 50000, 100000, 200000, 500000],
};

function FxCalculator({ currency, onSpeak }: { currency: string; onSpeak?: (local: string) => void }) {
  const rates = useKrwRates([currency]);
  const rate = rates?.[currency];
  const [amount, setAmount] = useState("");
  const [toKrw, setToKrw] = useState(true);
  const n = parseAmount(amount);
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
      <div
        aria-live="polite"
        className="min-h-14 px-3 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]"
      >
        {rate == null ? (
          <span className="text-caption text-[var(--color-text-3)]">{rates ? "환율을 못 불러왔어" : "환율 불러오는 중…"}</span>
        ) : result != null ? (
          <span className="text-display font-bold tabular-nums">{formatMoney(result, to)}</span>
        ) : (
          <span className="text-caption text-[var(--color-text-3)]">
            1 {currency} ≈ {formatMoney(rate, "KRW")} · 최근 환율 기준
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
    </div>
  );
}
