"use client";

// 현지 가이드 — 상황별 회화(크게 보여주기·듣기)와 생활 정보(긴급 번호·면세·쓰레기 등).
// Today 탭(여행 중·여행 전)에서 카드로 열림. 콘텐츠는 lib/local-guide.
import { useState } from "react";
import {
  BookOpen,
  ChevronRight,
  Hand,
  House,
  Info,
  Phone,
  ShoppingBag,
  Siren,
  TrainFront,
  UtensilsCrossed,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { DraggableSheet } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { localGuideFor, type GuideIcon, type LocalGuide, type Phrase } from "@/lib/local-guide";
import { AddressScreen } from "./show-address";

const ICONS: Record<GuideIcon, LucideIcon> = {
  hand: Hand,
  food: UtensilsCrossed,
  shop: ShoppingBag,
  train: TrainFront,
  home: House,
  alert: Siren,
  info: Info,
};

export function LocalGuideCard({ timezone, className }: { timezone: string; className?: string }) {
  const guide = localGuideFor(timezone);
  const [open, setOpen] = useState(false);
  if (!guide) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "pressable w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] text-left",
          className,
        )}
      >
        <BookOpen aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
        <span className="flex-1 min-w-0">
          <span className="block text-body-s">{guide.country} 회화 · 생활 정보</span>
          <span className="block text-micro text-[var(--color-text-3)] truncate">
            식당·쇼핑·택시 한마디, 긴급 전화, 현지 생활 팁
          </span>
        </span>
        <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
      </button>
      <LocalGuideSheet guide={guide} open={open} onOpenChange={setOpen} />
    </>
  );
}

function LocalGuideSheet({
  guide,
  open,
  onOpenChange,
}: {
  guide: LocalGuide;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [view, setView] = useState<"talk" | "info">("talk");
  const [shown, setShown] = useState<Phrase | null>(null);
  const hydrated = useHydrated();
  const canSpeak = hydrated && typeof window !== "undefined" && "speechSynthesis" in window;

  function speak(p: Phrase) {
    const u = new SpeechSynthesisUtterance(p.local);
    u.lang = guide.lang;
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`${guide.country} 가이드`}
      srDescription="상황별 현지 회화와 생활 정보"
    >
      <div role="tablist" aria-label="가이드" className="grid grid-cols-2 gap-1 p-1 mb-4 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
        {(
          [
            ["talk", "회화"],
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

      {view === "talk" ? (
        <div className="flex flex-col gap-5 pb-4">
          <p className="text-caption text-[var(--color-text-3)]">
            문장을 누르면 화면 가득 크게 — 직원에게 보여줘.
            {canSpeak && " 스피커 버튼은 소리로 들려줘."}
          </p>
          {guide.groups.map((g) => {
            const Icon = ICONS[g.icon];
            return (
              <section key={g.title} aria-label={g.title}>
                <h3 className="flex items-center gap-1.5 mb-2 text-caption font-semibold text-[var(--color-text-2)]">
                  <Icon aria-hidden className="w-4 h-4" />
                  {g.title}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {g.phrases.map((p) => (
                    <li key={p.local} className="flex items-stretch gap-1.5">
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
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5 pb-4">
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
      />
    </DraggableSheet>
  );
}
