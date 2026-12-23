"use client";

// 현지 가이드 시트 — 회화·환율·생활 정보. 콘텐츠(lib/local-guide)와 함께 열 때만 불러옴
// (local-guide.tsx 의 next/dynamic) — 여행 화면 첫 로딩 번들에서 ~10KB(gzip) 덜어냄.
import { useRef, useState } from "react";
import {
  AirVent,
  Bath,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Ear,
  Hand,
  House,
  Info,
  Leaf,
  Microwave,
  Phone,
  Pill,
  ShoppingBag,
  ShoppingBasket,
  Signpost,
  TriangleAlert,
  Siren,
  Star,
  Toilet,
  Trash2,
  TrainFront,
  UtensilsCrossed,
  Volume2,
  WashingMachine,
  type LucideIcon,
} from "lucide-react";
import { chipClass, DraggableSheet } from "@/components/ui";
import { cn } from "@/lib/utils";
import { SeasonLines } from "@/components/season-lines";
import { climateFor } from "@/lib/climate";
import { CITY_FOOD } from "@/lib/city-food";
import { localGuideFor, seasonTipsFor, type GuideIcon, type Line, type LocalGuide, type Phrase, type ReadGroup, type ReadIcon } from "@/lib/local-guide";
import { AddressScreen } from "./show-address";
import { FxCalculator } from "./fx-calculator";
import { PhraseBuilder } from "./phrase-builder";
import { speak as speakText, useCanSpeak } from "@/lib/speak";
import { GarbageLookup } from "./garbage-lookup";
import { useTripLocalDate } from "@/lib/hooks/use-trip-local-date";

const READ_ICONS: Record<ReadIcon, LucideIcon> = {
  aircon: AirVent,
  washer: WashingMachine,
  bath: Bath,
  toilet: Toilet,
  kitchen: Microwave,
  food: ShoppingBasket,
  drug: Pill,
  home: House,
  sign: Signpost,
  alert: TriangleAlert,
};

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
  city,
  notes,
  months,
  open,
  onOpenChange,
}: {
  timezone: string;
  city: string | null;
  notes: string | null;
  months: number[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const guide = localGuideFor(timezone);
  const today = useTripLocalDate(timezone);
  if (!guide) return null;
  return <LocalGuideSheet guide={guide} timezone={timezone} city={city} notes={notes} today={today} open={open} onOpenChange={onOpenChange} months={months} seasons={seasonTipsFor(timezone, months, city)} />;
}

function LocalGuideSheet({
  guide,
  timezone,
  city,
  notes,
  today,
  open,
  onOpenChange,
  months,
  seasons,
}: {
  guide: LocalGuide;
  timezone: string;
  city: string | null;
  notes: string | null;
  /** 여행지 기준 오늘 */
  today: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  months: number[];
  seasons: { month: number; text: string }[];
}) {
  const [view, setView] = useState<"talk" | "read" | "fx" | "info">("talk");
  const topRef = useRef<HTMLDivElement>(null);
  // 화면이 바뀌면 맨 위부터 — 안 그러면 앞 탭에서 스크롤한 만큼 내려가서 열림
  const toTop = () => topRef.current?.closest(".overflow-y-auto")?.scrollTo({ top: 0 });
  const [garbage, setGarbage] = useState(false); // 생활 안의 쓰레기 분류 찾기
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
  // 지금이 여행 중이면 이번 달, 아니면 여행 첫 달
  const thisMonth = Number(today.slice(5, 7));
  const foodMonth = months.length === 0 || months.includes(thisMonth) ? thisMonth : months[0];
  const inSeason = guide.season?.[foodMonth];
  const food = city && timezone === "Asia/Tokyo" ? CITY_FOOD[city] : undefined;
  // 예전에 ★ 해 둔 안내문은 이제 읽기 표에 있음
  const allPhrases: Phrase[] = [...guide.groups.flatMap((g) => g.phrases), ...(guide.read ?? []).flatMap((g) => g.items)];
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
      <div ref={topRef} className="sticky top-0 z-10 -mx-5 px-5 pt-4 pb-3 mb-1 bg-[var(--color-overlay)] flex flex-col gap-2">
        <div role="tablist" aria-label="가이드" className={cn("grid gap-1 p-1", guide.read ? "grid-cols-4" : "grid-cols-3", "rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]")}>
          {(
            [
              ["talk", "회화"],
              ...(guide.read ? ([["read", "읽기"]] as const) : []),
              ["fx", "환율"],
              ["info", guide.read ? "생활" : "생활 정보"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => {
                toTop();
                setView(v);
                setGarbage(false);
              }}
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

      {view === "read" ? (
        <ReadTable groups={guide.read ?? []} lang={guide.lang} onShow={setShown} />
      ) : view === "info" && garbage ? (
        <div className="pb-4">
          <button type="button" onClick={() => {
              toTop();
              setGarbage(false);
            }} className="pressable -ml-1 h-10 px-1 inline-flex items-center gap-1 text-caption text-[var(--color-text-2)]">
            <ChevronLeft aria-hidden className="w-4 h-4" />
            생활 정보
          </button>
          <GarbageLookup notes={notes} timezone={timezone} />
        </div>
      ) : view === "fx" ? (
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
                {city && <span className="text-micro font-normal text-[var(--color-text-3)]">기온은 {city} 평년</span>}
              </h3>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {seasons.map((t) => (
                  <li key={t.month} className="flex gap-2 text-caption text-[var(--color-text-2)] leading-relaxed">
                    <span className="shrink-0 w-8 font-mono font-semibold text-[var(--color-text)]">{t.month}월</span>
                    <span>
                      {(() => {
                        const c = climateFor(city, t.month);
                        return c && (
                          <b className="block font-semibold tabular-nums text-[var(--color-text)]">
                            낮 {c.max}° · 아침 {c.min}° — {c.wear}
                          </b>
                        );
                      })()}
                      <SeasonLines text={t.text} />
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          )}
          {timezone === "Asia/Tokyo" && (
            <li>
              <button
                type="button"
                onClick={() => {
                  toTop();
                  setGarbage(true);
                }}
                className="pressable w-full min-h-12 px-3 py-2 flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-left"
              >
                <Trash2 aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
                <span className="shrink-0 text-body-s font-semibold">쓰레기 분류 찾기</span>
                <span className="flex-1 min-w-0 truncate text-caption text-[var(--color-text-3)]">우산·배터리는 어디에?</span>
                <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
              </button>
            </li>
          )}
          {inSeason && (
            // 접어 둠 — 긴급 전화가 목록 아래로 밀리지 않게
            <li className="rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
              <details className="group">
                <summary className="pressable list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-12 px-3 py-2 flex items-center gap-2">
                  <Leaf aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
                  <span className="shrink-0 text-body-s font-semibold">{foodMonth}월 제철</span>
                  <span className="flex-1 min-w-0 truncate text-caption text-[var(--color-text-3)]">
                    {inSeason.map((it) => it.ko.split(" — ")[0]).join("·")}
                  </span>
                  <ChevronDown aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-180" />
                </summary>
                <ul className="border-t border-[var(--color-line)] divide-y divide-[var(--color-line)]">
                  {inSeason.map((it) => (
                    <li key={it.local}>
                      <LineRow it={it} lang={guide.lang} onShow={setShown} />
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )}
          {food && (
            <li className="rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
              <details className="group">
                <summary className="pressable list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-12 px-3 py-2 flex items-center gap-2">
                  <UtensilsCrossed aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
                  <span className="shrink-0 text-body-s font-semibold">{city === "나하" ? "오키나와" : city}에서 먹어 볼 것</span>
                  <span className="flex-1 min-w-0 truncate text-caption text-[var(--color-text-3)]">
                    {food.map((it) => it.ko.split(" — ")[0]).join("·")}
                  </span>
                  <ChevronDown aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-180" />
                </summary>
                <ul className="border-t border-[var(--color-line)] divide-y divide-[var(--color-line)]">
                  {food.map((it) => (
                    <li key={it.local}>
                      <LineRow it={it} lang={guide.lang} onShow={setShown} />
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )}
          {guide.info.filter((it) => it.tel).map((it) => (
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
          {/* 나머지는 제목만 — 스무 장 넘는 글에서 찾는 것만 펼침 */}
          <li className="rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] divide-y divide-[var(--color-line)]">
            {guide.info.filter((it) => !it.tel).map((it) => (
              <details key={it.title} className="group">
                <summary className="pressable list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-12 px-3 py-2 flex items-center gap-2 text-body-s font-semibold">
                  <span className="flex-1 min-w-0">{it.title}</span>
                  <ChevronDown aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-3 pb-3 text-body-s text-[var(--color-text-2)] leading-relaxed">{it.body}</p>
              </details>
            ))}
          </li>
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

// 읽기 표 — 기계 앞에서 글자를 찾는 용. 먼저 무엇 앞에 있는지 고르고, 그 표만.
function ReadTable({ groups, lang, onShow }: { groups: ReadGroup[]; lang: string; onShow: (p: Pick<Phrase, "local" | "reading">) => void }) {
  const [at, setAt] = useState(0);
  const g = groups[at];
  if (!g) return null;
  return (
    <div className="pb-4">
      <div role="group" aria-label="무엇을 읽을지" className="grid grid-cols-3 gap-1.5">
        {groups.map((x, i) => {
          const Icon = READ_ICONS[x.icon];
          return (
            <button
              key={x.title}
              type="button"
              aria-pressed={i === at}
              onClick={() => setAt(i)}
              className={cn(
                "pressable min-h-16 px-1.5 py-2 flex flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border text-micro font-semibold text-center text-balance",
                i === at
                  ? "border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_10%,var(--color-surface))]"
                  : "border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-text-2)]",
              )}
            >
              <Icon aria-hidden className="w-5 h-5" />
              {x.title}
            </button>
          );
        })}
      </div>
      <ul aria-label={g.title} className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)]">
        {g.items.map((it) => (
          <li key={it.local}>
            <LineRow it={it} lang={lang} onShow={onShow} />
          </li>
        ))}
      </ul>
    </div>
  );
}

// 현지 글자 | 뜻 한 줄 — 누르면 크게
function LineRow({ it, lang, onShow }: { it: Line; lang: string; onShow: (p: Pick<Phrase, "local" | "reading">) => void }) {
  return (
    <button type="button" onClick={() => onShow(it)} className="pressable w-full px-3 py-2.5 grid grid-cols-[2fr_3fr] gap-3 items-center text-left">
      <span className="min-w-0">
        <span lang={lang} className="block text-body font-bold break-keep">{it.local}</span>
        <span className="block text-micro text-[var(--color-text-3)]">{it.reading}</span>
      </span>
      <span className="min-w-0 text-body-s">{it.ko}</span>
    </button>
  );
}
