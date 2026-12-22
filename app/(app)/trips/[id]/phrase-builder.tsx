"use client";

// 일본어 문장 만들기 — 못 먹는 것 카드(매 끼니 같은 걸 보여 주니 이 기기에 저장)·예약 문장·증상 설명.
// 정해진 회화로는 안 되는 '내 상황' 을 칩으로 고르면 문장이 됨 (lib/ja-phrase). 오프라인에서도.
import { useState } from "react";
import { CalendarClock, ChevronRight, Maximize2, Minus, Plus, Stethoscope, Volume2, WheatOff } from "lucide-react";
import { chipClass } from "@/components/ui";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { AVOID_FOODS, avoidPhrase, FEVERS, MAX_PEOPLE, MED_NOTES, reservePhrase, SINCE, SYMPTOMS, symptomPhrase, type JaPhrase } from "@/lib/ja-phrase";
import { cn } from "@/lib/utils";

type Avoid = { ids: string[]; allergy: boolean; strict: boolean };
function parseAvoid(raw: string | null | undefined): Avoid {
  try {
    const v = JSON.parse(raw ?? "null");
    if (v && Array.isArray(v.ids)) return { ids: v.ids, allergy: v.allergy !== false, strict: !!v.strict };
  } catch {
    /* 깨진 값 */
  }
  return { ids: [], allergy: true, strict: false };
}

type Props = { onShow: (p: JaPhrase) => void; onSpeak?: (p: JaPhrase) => void };

export function PhraseBuilder({ today, ...out }: Props & { /** 여행지 기준 오늘 YYYY-MM-DD */ today: string }) {
  return (
    <section aria-label="문장 만들기" className="flex flex-col gap-1.5">
      <AvoidCard {...out} />
      <ReserveCard today={today} {...out} />
      <SymptomCard {...out} />
    </section>
  );
}

function AvoidCard({ onShow, onSpeak }: Props) {
  const [raw, setRaw] = useLocalStorageString("gotrip:food-avoid");
  const v = parseAvoid(raw);
  const set = (patch: Partial<Avoid>) => setRaw(JSON.stringify({ ...v, ...patch }));
  const phrase = avoidPhrase(v.ids, v);
  const picked = AVOID_FOODS.filter((f) => v.ids.includes(f.id)).map((f) => f.ko).join("·");
  return (
    <Card Icon={WheatOff} title="못 먹는 것 카드" sub={picked || "알레르기·못 먹는 재료를 골라 직원에게 보여주기"}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="못 먹는 재료">
        {AVOID_FOODS.map((f) => {
          const on = v.ids.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              onClick={() => set({ ids: on ? v.ids.filter((x) => x !== f.id) : [...v.ids, f.id] })}
              className={chipClass(on)}
            >
              {f.ko}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--color-line)]" role="group" aria-label="이유">
        <button type="button" aria-pressed={v.allergy} onClick={() => set({ allergy: true })} className={cn(chipClass(v.allergy), "mt-1.5")}>
          알레르기
        </button>
        <button type="button" aria-pressed={!v.allergy} onClick={() => set({ allergy: false })} className={cn(chipClass(!v.allergy), "mt-1.5")}>
          그냥 못 먹어
        </button>
        <button type="button" aria-pressed={v.strict} onClick={() => set({ strict: !v.strict })} className={cn(chipClass(v.strict), "mt-1.5")}>
          조금도 안 돼
        </button>
      </div>
      {phrase && <Result phrase={phrase} onShow={onShow} onSpeak={onSpeak} />}
    </Card>
  );
}

function ReserveCard({ today, onShow, onSpeak }: Props & { today: string }) {
  const [iso, setIso] = useState(today);
  const [time, setTime] = useState("19:00");
  const [people, setPeople] = useState(2);
  // 정각·30분만 — 예약은 대개 그 단위
  const times = Array.from({ length: 27 }, (_, i) => `${String(9 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
  const phrase = iso ? reservePhrase({ iso, time, people, today }) : null;
  const field = "h-11 px-2.5 rounded-[var(--radius-md)] bg-[var(--color-app)] border border-[var(--color-line)] text-body-s outline-none focus:border-[var(--color-cyan)]";
  const step = "pressable tap-target w-9 h-9 inline-flex items-center justify-center rounded-full border border-[var(--color-line-2)] disabled:opacity-40";
  return (
    <Card Icon={CalendarClock} title="예약 문장" sub="날짜·시각·인원을 고르면 일본어로">
      <div className="grid grid-cols-2 gap-2">
        <input type="date" value={iso} min={today} onChange={(e) => setIso(e.target.value)} aria-label="예약 날짜" className={cn(field, "min-w-0 w-full")} />
        <select value={time} onChange={(e) => setTime(e.target.value)} aria-label="예약 시각" className={cn(field, "min-w-0 w-full")}>
          {times.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-caption text-[var(--color-text-2)]">인원</span>
        <button type="button" aria-label="인원 줄이기" disabled={people <= 1} onClick={() => setPeople(people - 1)} className={step}>
          <Minus aria-hidden className="w-4 h-4" />
        </button>
        <span aria-live="polite" className="min-w-8 text-center text-body font-semibold tabular-nums">{people}명</span>
        <button type="button" aria-label="인원 늘리기" disabled={people >= MAX_PEOPLE} onClick={() => setPeople(people + 1)} className={step}>
          <Plus aria-hidden className="w-4 h-4" />
        </button>
      </div>
      {phrase && <Result phrase={phrase} onShow={onShow} onSpeak={onSpeak} />}
    </Card>
  );
}

// 약국·병원에서 아픈 걸 말로 설명하기 — 몸 상태라 기기에도 저장하지 않음
function SymptomCard({ onShow, onSpeak }: Props) {
  const [ids, setIds] = useState<string[]>([]);
  const [since, setSince] = useState<string>("yesterday");
  const [fever, setFever] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [at, setAt] = useState<"pharmacy" | "clinic">("pharmacy");
  const phrase = symptomPhrase({ ids, since, fever, notes, at });
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const chips = (label: string, list: readonly { id: string; ko: string }[], on: (id: string) => boolean, pick: (id: string) => void) => (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="w-full text-micro text-[var(--color-text-3)]">{label}</span>
      {list.map((x) => (
        <button key={x.id} type="button" aria-pressed={on(x.id)} onClick={() => pick(x.id)} className={chipClass(on(x.id))}>
          {x.ko}
        </button>
      ))}
    </div>
  );
  return (
    <Card Icon={Stethoscope} title="아플 때 — 증상 설명" sub="약국·병원에서 보여줄 문장으로">
      {chips("어디가 어떻게", SYMPTOMS, (id) => ids.includes(id), (id) => setIds(toggle(ids, id)))}
      {ids.length > 0 && (
        <>
          {ids.includes("fever") &&
            chips("몇 도", FEVERS.map((f) => ({ id: f.t, ko: `${f.t}도` })), (id) => fever === id, (id) => setFever(fever === id ? null : id))}
          {chips("언제부터", SINCE, (id) => since === id, setSince)}
          {chips("알려 줄 것", MED_NOTES, (id) => notes.includes(id), (id) => setNotes(toggle(notes, id)))}
          {chips("어디서", [{ id: "pharmacy", ko: "약국" }, { id: "clinic", ko: "병원" }], (id) => at === id, (id) => setAt(id as typeof at))}
        </>
      )}
      {phrase && <Result phrase={phrase} onShow={onShow} onSpeak={onSpeak} />}
      <p className="text-micro text-[var(--color-text-3)] leading-relaxed">
        숨쉬기 힘들거나 가슴이 심하게 아프면 문장 말고 바로{" "}
        <a href="tel:119" className="tap-target whitespace-nowrap font-semibold text-[var(--color-danger)]">
          119 구급차
        </a>
      </p>
    </Card>
  );
}

function Card({
  Icon,
  title,
  sub,
  children,
}: {
  Icon: React.ComponentType<{ className?: string }>;
  title: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
      <summary className="pressable cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-3 px-3 py-2.5">
        <Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
        <span className="flex-1 min-w-0">
          <span className="block text-body-s font-semibold">{title}</span>
          <span className="block truncate text-micro text-[var(--color-text-3)]">{sub}</span>
        </span>
        <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-90" />
      </summary>
      <div className="px-3 pb-3 flex flex-col gap-2.5">{children}</div>
    </details>
  );
}

function Result({ phrase, onShow, onSpeak }: Props & { phrase: JaPhrase }) {
  const btn = "pressable flex-1 h-11 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] text-body-s font-semibold";
  return (
    <div>
      <p lang="ja-JP" className="text-body font-semibold leading-relaxed">{phrase.local}</p>
      <p className="mt-0.5 text-micro text-[var(--color-text-3)] leading-relaxed">{phrase.reading}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => onShow(phrase)} className={cn(btn, "bg-[var(--color-cyan)] text-[var(--color-app)]")}>
          <Maximize2 aria-hidden className="w-4 h-4" />
          크게 보여주기
        </button>
        {onSpeak && (
          <button type="button" onClick={() => onSpeak(phrase)} className={cn(btn, "border border-[var(--color-line-2)]")}>
            <Volume2 aria-hidden className="w-4 h-4" />
            들려주기
          </button>
        )}
      </div>
    </div>
  );
}
