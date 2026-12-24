"use client";

// 숙소 후보 비교 — 정하기 전 단계. 관리비·광열비·청소비까지 더한 총액으로 줄 세우고, 고르면 숙소 예약으로.
import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Copy, ExternalLink, MapPin, MessageCircleQuestion, Plus, Scale, Share, TrainFront } from "lucide-react";
import { Button, DraggableSheet, chipClass, useConfirm } from "@/components/ui";
import { useUpdateStayOptions, type TripDetail } from "@/lib/hooks/use-trip-data";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { useShareText } from "@/lib/hooks/use-share-text";
import { defaultCurrency, formatMoney } from "@/lib/money";
import type { StayOption } from "@/lib/schemas/stay-option";
import { lodgingTax } from "@/lib/lodging-tax";
import { MAX_STAY_OPTIONS, rankStays, staysText, stayTotal } from "@/lib/stay-options";
import { stayGaps } from "@/lib/stay-gaps";
import { rankStayAreas, stayAreaIn, stayCityOf, usualKm } from "@/lib/stay-areas";
import { landingOf } from "@/lib/airport-access";
import { defaultQuestions, inquiryText, QUESTIONS, type InquiryLang } from "@/lib/stay-inquiry";
import { useToast } from "@/lib/toast";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { BookingDialog } from "./booking-dialog";

// 한 달 살기 숙소에서 갈리는 것들
const FEATURES = ["세탁기", "주방", "와이파이", "책상", "엘리베이터", "욕실 분리"];
const PER: { key: StayOption["per"]; label: string }[] = [
  { key: "month", label: "한 달" },
  { key: "night", label: "1박" },
  { key: "total", label: "전체" },
];

/** 숙소를 아직 다 안 정한 여행에서만 — 후보가 있거나 일주일 넘는 여행 */
export function StayCompareCard({ trip, className }: { trip: TripDetail; className?: string }) {
  const [open, setOpen] = useState(false);
  const options = trip.stayOptions ?? [];
  const nights = trip.days.length - 1;
  const hasStay = trip.bookings.some((b) => b.kind === "stay");
  if (nights < 1 || (options.length === 0 && (hasStay || nights < 6))) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("pressable w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] text-left", className)}
      >
        <Scale aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-violet)]" />
        <span className="flex-1 min-w-0">
          <span className="block text-body-s font-semibold">숙소 후보 비교{options.length > 0 && ` · ${options.length}곳`}</span>
          <span className="block text-caption text-[var(--color-text-3)]">
            {options.length > 0 ? "관리비·청소비까지 더한 총액 순" : `관리비·청소비까지 더하면 ${nights}박에 얼마인지`}
          </span>
        </span>
        <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-4)]" />
      </button>
      <StayCompareSheet trip={trip} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function StayCompareSheet({ trip, open, onClose }: { trip: TripDetail; open: boolean; onClose: () => void }) {
  const [editing, setEditing] = useState<StayOption | "new" | null>(null);
  // 동네 목록에서 고른 동네 — 새 후보의 동네 칸을 채움
  const [area, setArea] = useState("");
  const [picked, setPicked] = useState<StayOption | null>(null);
  const [asking, setAsking] = useState<StayOption | null>(null);
  // 이미 숙소를 일부 정했으면 비어 있는 첫 구간을, 아니면 여행 전체를 채움
  const start = trip.startDate.slice(0, 10);
  const empty = stayGaps(trip.startDate, trip.endDate, trip.bookings)[0];
  const nights = empty?.nights ?? trip.days.length - 1;
  const gap = empty ?? { from: start, to: trip.days.at(-2)?.date.slice(0, 10) ?? start };
  return (
    <>
      <DraggableSheet
        open={open}
        onOpenChange={(v) => {
          if (v) return;
          // 쓰다가 밀어 내리면 목록으로 돌아가지 않고 닫힘 — 다시 열면 목록부터
          setEditing(null);
          setAsking(null);
          onClose();
        }}
        title={asking ? "숙소에 물어보기" : editing ? (editing === "new" ? "후보 추가" : "후보 고치기") : "숙소 후보 비교"}
        srDescription="숙소 후보를 총액으로 비교"
      >
        {asking ? (
          <Inquiry trip={trip} option={asking} from={gap.from} lastNight={gap.to} onBack={() => setAsking(null)} />
        ) : editing ? (
          <OptionForm key={editing === "new" ? "new" : editing.id} trip={trip} nights={nights} initial={editing === "new" ? null : editing} area={area} onDone={() => setEditing(null)} />
        ) : (
          <OptionList
            trip={trip}
            nights={nights}
            onEdit={(o, near) => {
              setArea(near ?? "");
              setEditing(o);
            }}
            onAsk={setAsking}
            onPick={(o) => {
              onClose();
              setPicked(o);
            }}
          />
        )}
      </DraggableSheet>
      <BookingDialog
        tripId={trip.id}
        open={picked != null}
        onOpenChange={(v) => !v && setPicked(null)}
        mode={{
          kind: "create",
          gap: { from: gap.from, to: gap.to },
          preset: picked
            ? {
                kind: "stay",
                title: picked.name,
                location: picked.area ?? "",
                notes: [`총 ${formatMoney(stayTotal(picked, nights), picked.currency)} (${nights}박)`, picked.deposit ? `보증금 ${formatMoney(picked.deposit, picked.currency)}` : null, picked.notes, picked.link]
                  .filter(Boolean)
                  .join("\n"),
              }
            : undefined,
        }}
      />
    </>
  );
}

function OptionList({ trip, nights, onEdit, onAsk, onPick }: { trip: TripDetail; nights: number; onAsk: (o: StayOption) => void; onEdit: (o: StayOption | "new", area?: string) => void; onPick: (o: StayOption) => void }) {
  const share = useShareText();
  const options = trip.stayOptions ?? [];
  const local = defaultCurrency(trip.timezone);
  const rates = useKrwRates([local, trip.budgetCurrency ?? local, ...options.map((o) => o.currency)]);
  const krwOf = (c: string) => (c === "KRW" ? 1 : rates?.[c]);
  const convertTo = (to: string) => (v: number, from: string) => {
    if (from === to) return v;
    const [a, b] = [krwOf(from), krwOf(to)];
    return a && b ? (v * a) / b : null;
  };
  // 차이는 현지 통화로 (모두 원화로 적었으면 원화)
  const base = options.length > 0 && options.every((o) => o.currency === "KRW") ? "KRW" : local;
  const rows = rankStays(options, nights, convertTo(base));
  // 환율을 모르는 후보가 섞이면 순서를 말하지 않음 — 못 견준 채로 '제일 쌈'이 붙던 것
  const ranked = rows.length > 1 && rows.every((r) => r.more != null);
  // 숙소를 일부만 정했으면 남은 밤만 계산하는 중 — 전체 숙소 예산과 견주면 늘 '예산 안'
  const partial = nights < trip.days.length - 1;
  const stayBudget = partial ? undefined : trip.budgetPlan?.stay;
  const pins = trip.places.filter((p) => p.category !== "stay");
  const city = stayCityOf(trip.title, pins);
  return (
    <div className="flex flex-col gap-3 pt-3 pb-6">
      {rows.length === 0 && (
        <p className="text-body-s text-[var(--color-text-2)] leading-relaxed">
          집세가 싸 보여도 관리비·광열비·청소비를 더하면 순서가 바뀌어. 마음에 드는 곳을 적어 두면 {nights}박 총액으로 줄 세워 줄게.
        </p>
      )}
      {partial && rows.length > 0 && <p className="text-caption text-[var(--color-text-2)]">아직 숙소가 없는 {nights}박만 계산했어</p>}
      {rows.length > 1 && !ranked && rates && <p className="text-caption text-[var(--color-text-2)]">환율을 못 불러와서 통화가 다른 후보끼리는 아직 못 견줘</p>}
      <ol className="flex flex-col gap-2.5">
        {rows.map(({ option: o, total, perNight, more }, i) => {
          const krw = o.currency !== "KRW" && krwOf(o.currency) ? total * krwOf(o.currency)! : null;
          const inBudgetCur = stayBudget && trip.budgetCurrency ? convertTo(trip.budgetCurrency)(total, o.currency) : null;
          const known = stayAreaIn(o.area, city) ?? stayAreaIn(o.name, city);
          const km = known && usualKm(known, pins);
          const yen = convertTo("JPY")(perNight, o.currency);
          const tax = (yen != null && trip.timezone === "Asia/Tokyo" && lodgingTax(city, yen, trip.startDate.slice(0, 10))) || 0;
          const over = stayBudget && inBudgetCur != null ? inBudgetCur - stayBudget : null;
          return (
            <li key={o.id} className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
              <div className="flex items-start gap-2">
                <button type="button" onClick={() => onEdit(o)} aria-label={`${o.name} 고치기`} className="pressable flex-1 min-w-0 min-h-10 text-left">
                  <span className="block font-semibold line-clamp-2">{o.name}</span>
                  {(o.area || o.walkMin != null) && (
                    <span className="mt-0.5 flex items-center gap-1 text-caption text-[var(--color-text-3)]">
                      <TrainFront aria-hidden className="w-3.5 h-3.5 shrink-0" />
                      <span className="min-w-0 truncate">{[o.area, o.walkMin != null ? `역에서 ${o.walkMin}분` : null].filter(Boolean).join(" · ")}</span>
                    </span>
                  )}
                  {km != null && (
                    <span className="mt-0.5 flex items-center gap-1 text-caption text-[var(--color-text-3)] tabular-nums">
                      <MapPin aria-hidden className="w-3.5 h-3.5 shrink-0" />
                      담은 곳까지 보통 {km.toFixed(1)}km
                    </span>
                  )}
                </button>
                {ranked && more != null && (
                  <span className={cn("shrink-0 pt-0.5 text-caption tabular-nums whitespace-nowrap", i === 0 ? "font-semibold text-[var(--color-cyan)]" : "text-[var(--color-text-3)]")}>
                    {i === 0 ? "제일 쌈" : `+${formatMoney(Math.round(more), base)}`}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 tabular-nums">
                <span className="text-heading font-bold">{formatMoney(total, o.currency)}</span>
                <span className="text-caption text-[var(--color-text-3)]">
                  {nights}박 · 1박 {formatMoney(perNight, o.currency)}
                  {krw != null && ` · ≈ ${formatMoney(Math.round(krw / 1000) * 1000, "KRW")}`}
                </span>
              </div>
              {o.per === "total" && !!o.nights && o.nights !== nights && (
                <p className="text-caption text-[var(--color-amber)]">{o.nights}박 값을 나눠 어림한 것 — {nights}박 가격을 다시 확인해</p>
              )}
              {(!!o.deposit || over != null) && (
                <p className="text-caption tabular-nums text-[var(--color-text-3)]">
                  {!!o.deposit && `보증금 ${formatMoney(o.deposit, o.currency)} 따로`}
                  {!!o.deposit && over != null && " · "}
                  {over != null && (
                    <span className={over > 0 ? "text-[var(--color-amber)]" : "text-[var(--color-living)]"}>
                      숙소 예산{over > 0 ? `보다 ${formatMoney(Math.round(over), trip.budgetCurrency!)} 많음` : " 안"}
                    </span>
                  )}
                </p>
              )}
              {tax > 0 && (
                <p className="text-caption tabular-nums text-[var(--color-text-3)]">
                  호텔·민박이면 숙박세 {formatMoney(tax * nights, "JPY")} 따로 (1명, 1박 {formatMoney(tax, "JPY")})
                </p>
              )}
              {!!o.has?.length && <p className="mt-1 text-caption text-[var(--color-text-2)]">{o.has.join(" · ")}</p>}
              {o.notes && <p className="mt-1 text-caption text-[var(--color-text-2)] whitespace-pre-line">{o.notes}</p>}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-1 gap-y-2">
                <Button size="sm" variant={ranked && i === 0 ? "primary" : "tonal"} onClick={() => onPick(o)} className="mr-1">
                  여기로 정하기
                </Button>
                <button type="button" onClick={() => onAsk(o)} aria-label={`${o.name}에 물어보기`} className="pressable tap-target inline-flex items-center gap-1 h-8 px-2 text-caption text-[var(--color-cyan)]">
                  <MessageCircleQuestion aria-hidden className="w-3.5 h-3.5" /> 물어보기
                </button>
                {o.link && (
                  <a
                    href={o.link}
                    target="_blank"
                    rel="noreferrer"
                    className="pressable tap-target inline-flex items-center gap-1 h-8 px-2 text-caption text-[var(--color-cyan)]"
                  >
                    <ExternalLink aria-hidden className="w-3.5 h-3.5" /> 사이트
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex gap-2">
        <Button variant={rows.length === 0 ? "primary" : "tonal"} className="flex-1" disabled={rows.length >= MAX_STAY_OPTIONS} onClick={() => onEdit("new")}>
          <Plus aria-hidden className="w-4 h-4" /> 후보 추가
        </Button>
        {rows.length > 0 && (
          <Button variant="tonal" onClick={() => share({ title: "숙소 후보", text: staysText(trip.title, nights, rows), copied: "숙소 후보를 복사했어" })}>
            <Share aria-hidden className="w-4 h-4" /> 공유
          </Button>
        )}
      </div>
      {city && <AreaPicker city={city} pins={pins} startOpen={rows.length === 0} onPick={(name) => onEdit("new", name)} full={rows.length >= MAX_STAY_OPTIONS} />}
    </div>
  );
}

// 예약 전에 숙소에 보낼 글 — 물어볼 것을 고르면 일본어·영어로
function Inquiry({ trip, option, from, lastNight, onBack }: { trip: TripDetail; option: StayOption; from: string; lastNight: string; onBack: () => void }) {
  const { show } = useToast();
  const share = useShareText();
  const [ids, setIds] = useState(() => defaultQuestions(option.has, landingOf(trip)?.late ?? false));
  const [lang, setLang] = useState<InquiryLang>(trip.timezone === "Asia/Tokyo" ? "ja" : "en");
  const to = new Date(Date.parse(lastNight) + 86_400_000).toISOString().slice(0, 10);
  const text = inquiryText({ lang, name: option.name, from, to, ids });
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      show({ variant: "success", title: "보낼 글을 복사했어" });
    } catch {
      show({ variant: "error", title: "복사 실패", description: "글을 길게 눌러 직접 복사해줘" });
    }
  }
  return (
    <div className="flex flex-col gap-3 pt-1 pb-6">
      <button type="button" onClick={onBack} className="pressable tap-target self-start inline-flex items-center gap-1 h-8 -ml-1 text-caption text-[var(--color-text-2)]">
        <ChevronLeft aria-hidden className="w-4 h-4" /> 후보 목록
      </button>
      <p className="font-semibold line-clamp-2">{option.name}</p>
      <div role="group" aria-label="물어볼 것" className="flex flex-wrap gap-2">
        {QUESTIONS.map((q) => {
          const on = ids.includes(q.id);
          return (
            <button key={q.id} type="button" aria-pressed={on} onClick={() => setIds(on ? ids.filter((x) => x !== q.id) : [...ids, q.id])} className={chipClass(on)}>
              {q.ko}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <span className="flex-1 text-caption font-semibold text-[var(--color-text-3)]">보낼 글</span>
        {(["ja", "en"] as const).map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={chipClass(lang === l)}>
            {l === "ja" ? "일본어" : "영어"}
          </button>
        ))}
      </div>
      <p lang={lang} className="select-text rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3 text-body-s leading-relaxed whitespace-pre-line break-words">{text}</p>
      <p className="text-caption text-[var(--color-text-3)]">날짜는 {formatDayMarker(from)} – {formatDayMarker(to)}. 답이 오면 후보의 메모에 적어 둬.</p>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={copy}>
          <Copy aria-hidden className="w-4 h-4" /> 복사
        </Button>
        <Button variant="tonal" onClick={() => share({ title: "숙소 문의", text, copied: "보낼 글을 복사했어" })}>
          <Share aria-hidden className="w-4 h-4" /> 공유
        </Button>
      </div>
    </div>
  );
}

// 어느 동네가 좋을까 — 후보를 찾기 전 단계. 담아 둔 곳에서 가까운 순
function AreaPicker({ city, pins, startOpen, full, onPick }: { city: string; pins: TripDetail["places"]; startOpen: boolean; full: boolean; onPick: (name: string) => void }) {
  const [tag, setTag] = useState<string | null>(null);
  const all = rankStayAreas(city, pins);
  const tags = [...new Set(all.flatMap((r) => r.area.tags))];
  const list = tag ? all.filter((r) => (r.area.tags as string[]).includes(tag)) : all;
  const byDistance = all[0].km != null;
  return (
    <details open={startOpen} className="group rounded-[var(--radius-lg)] border border-[var(--color-line)]">
      <summary className="pressable cursor-pointer list-none [&::-webkit-details-marker]:hidden min-h-12 px-3.5 flex items-center gap-2">
        <span className="flex-1 min-w-0">
          <span className="block text-body-s font-semibold">{city}, 어느 동네가 좋을까</span>
          {byDistance && <span className="block text-micro text-[var(--color-text-3)]">담은 곳에서 가까운 순 · 직선거리</span>}
        </span>
        <ChevronDown aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-3.5 pb-3">
        <div className="flex flex-wrap gap-1.5 pb-1.5" role="group" aria-label="동네 성격으로 거르기">
          {tags.map((t) => (
            <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)} className={chipClass(tag === t)}>
              {t}
            </button>
          ))}
        </div>
        <ul>
          {list.map(({ area, km }) => (
            <li key={area.name} className="py-2.5 border-t border-[var(--color-line)] first:border-t-0">
              <div className="flex items-baseline gap-2">
                <h3 className="min-w-0 text-body-s font-semibold">
                  {area.name} <span lang="ja" className="text-micro font-normal text-[var(--color-text-3)]">{area.ja}</span>
                </h3>
                {km != null && <span className="ml-auto shrink-0 text-caption tabular-nums text-[var(--color-text-2)]">보통 {km.toFixed(1)}km</span>}
              </div>
              <p className="flex items-center gap-1 text-caption text-[var(--color-text-3)]">
                <TrainFront aria-hidden className="w-3.5 h-3.5 shrink-0" />
                {area.line}
              </p>
              <p className="mt-0.5 text-caption text-[var(--color-text-2)] leading-relaxed">{area.note}</p>
              <div className="mt-1 flex items-center gap-2 text-micro text-[var(--color-text-3)]">
                <span className="flex-1 min-w-0">{area.tags.join(" · ")}</span>
                {!full && (
                  <button type="button" onClick={() => onPick(area.name)} aria-label={`${area.name} 숙소 후보 적기`} className="pressable tap-target shrink-0 px-1 text-caption font-semibold text-[var(--color-cyan)]">
                    후보 적기
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="pt-1 text-micro text-[var(--color-text-4)]">분위기는 대체로 그렇다는 얘기야 — 정하기 전에 역에서 집까지 길을 지도로 봐</p>
      </div>
    </details>
  );
}

const inputClass =
  "w-full h-11 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] outline-none focus:border-[var(--color-cyan)]";

function OptionForm({ trip, nights, initial, area, onDone }: { trip: TripDetail; nights: number; initial: StayOption | null; area: string; onDone: () => void }) {
  const save = useUpdateStayOptions(trip.id);
  const confirm = useConfirm();
  const { show } = useToast();
  const options = trip.stayOptions ?? [];
  const local = defaultCurrency(trip.timezone);
  const s = (v: number | null | undefined) => (v ? String(v) : "");
  const [f, setF] = useState({
    name: initial?.name ?? "",
    link: initial?.link ?? "",
    area: initial?.area ?? area,
    walk: initial?.walkMin != null ? String(initial.walkMin) : "",
    rent: s(initial?.rent),
    utility: s(initial?.utility),
    once: s(initial?.once),
    deposit: s(initial?.deposit),
    notes: initial?.notes ?? "",
  });
  const [cur, setCur] = useState(initial?.currency ?? options.at(-1)?.currency ?? local);
  const [per, setPer] = useState<StayOption["per"]>(initial?.per ?? options.at(-1)?.per ?? (nights >= 20 ? "month" : "night"));
  const [has, setHas] = useState<string[]>(initial?.has ?? []);
  const set = (k: keyof typeof f, digits = false) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = digits ? e.target.value.replace(/[^\d.,]/g, "") : e.target.value;
    setF((p) => ({ ...p, [k]: v }));
  };
  const num = (v: string) => Number(v.replace(/,/g, "")) || 0;
  // 앱에서 '공유 → 복사' 하면 앞에 설명이 붙어 옴 → 주소만
  const link = /https?:\/\/\S+/i.exec(f.link)?.[0] ?? null;
  // '전체' 값은 적을 때의 박수에 묶임 — 나중에 남은 밤만 비교해도 그만큼만 셈
  const wholeNights = initial?.per === "total" ? (initial.nights ?? nights) : nights;
  const option: StayOption = {
    id: initial?.id ?? "",
    name: f.name.trim(),
    link,
    area: f.area.trim() || null,
    walkMin: f.walk ? Math.min(120, Math.round(num(f.walk))) : null,
    currency: cur,
    per,
    rent: num(f.rent),
    nights: per === "total" ? wholeNights : null,
    utility: per === "total" ? null : num(f.utility) || null,
    once: num(f.once) || null,
    deposit: num(f.deposit) || null,
    has,
    notes: f.notes.trim() || null,
  };
  const total = stayTotal(option, nights);
  const ok = !!option.name && option.rent > 0;
  const unit = PER.find((p) => p.key === per)!.label;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // 닫다가 '저장' 을 고른 때 — 버튼은 잠겨 있어도 여기로 옴
    if (!ok) return show({ variant: "info", title: option.name ? "집세를 적어야 저장돼" : "이름을 적어야 저장돼" });
    const nextId = String(Math.max(0, ...options.map((o) => Number(o.id) || 0)) + 1);
    save.mutate(initial ? options.map((o) => (o.id === initial.id ? option : o)) : [...options, { ...option, id: nextId }]);
    onDone();
  }

  const money = (k: "rent" | "utility" | "once" | "deposit", label: string, hint: string) => (
    <label className="flex items-center gap-3">
      <span className="flex-1 min-w-0 leading-tight">
        <span className="block text-body-s">{label}</span>
        <span className="block text-micro text-[var(--color-text-3)]">{hint}</span>
      </span>
      <input value={f[k]} onChange={set(k, true)} inputMode="decimal" placeholder="0" className={cn(inputClass, "w-[8.5rem] shrink-0 text-right font-bold tabular-nums")} />
    </label>
  );

  return (
    <form data-keep onSubmit={submit} className="flex flex-col gap-3 pt-3 pb-6">
      <input value={f.name} onChange={set("name")} maxLength={100} placeholder="이름 — 예: 긴시초 먼슬리맨션" aria-label="숙소 이름" className={inputClass} />
      <input value={f.link} onChange={set("link")} maxLength={1000} placeholder="링크 (선택)" aria-label="링크" inputMode="url" autoCapitalize="none" className={inputClass} />
      <div className="flex gap-2">
        <input value={f.area} onChange={set("area")} maxLength={100} placeholder="동네·역 (선택)" aria-label="동네나 역" className={cn(inputClass, "flex-1 min-w-0")} />
        <label className="relative w-[7.5rem] shrink-0">
          <input value={f.walk} onChange={set("walk", true)} inputMode="numeric" placeholder="역까지" aria-label="역까지 걸어서 몇 분" className={cn(inputClass, "pr-8")} />
          <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-caption text-[var(--color-text-3)]">
            분
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex gap-1.5" role="group" aria-label="집세 단위">
          {PER.map((p) => (
            <button key={p.key} type="button" aria-pressed={per === p.key} onClick={() => setPer(p.key)} className={chipClass(per === p.key)}>
              {p.label}
            </button>
          ))}
        </span>
        <span className="flex gap-1.5 ml-auto" role="group" aria-label="통화">
          {[...new Set([local, "KRW"])].map((c) => (
            <button key={c} type="button" aria-pressed={cur === c} onClick={() => setCur(c)} className={chipClass(cur === c)}>
              {c}
            </button>
          ))}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {money("rent", `집세 (${unit})`, per === "month" ? "30박 기준" : per === "night" ? "하룻밤 가격" : `${wholeNights}박 전부`)}
        {per !== "total" && money("utility", `관리비·광열비 (${unit})`, "집세와 따로 적혀 있으면")}
        {money("once", "한 번만 내는 돈", "청소비·계약금·수수료")}
        {money("deposit", "보증금", "돌려받는 돈 — 총액엔 안 넣음")}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="있는 것">
        {FEATURES.map((x) => {
          const on = has.includes(x);
          return (
            <button key={x} type="button" aria-pressed={on} onClick={() => setHas(on ? has.filter((h) => h !== x) : [...has, x])} className={chipClass(on)}>
              {x}
            </button>
          );
        })}
      </div>
      <input value={f.notes} onChange={set("notes")} maxLength={300} placeholder="메모 (선택) — 예: 1층, 무료 취소 1/20까지" aria-label="메모" className={inputClass} />
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 tabular-nums" aria-live="polite">
          {option.rent > 0 && (
            <>
              <div className="font-bold">{formatMoney(total, cur)}</div>
              <div className="text-micro text-[var(--color-text-3)]">
                {nights}박 총액 · 1박 {formatMoney(Math.round(total / nights), cur)}
              </div>
            </>
          )}
        </div>
        <Button type="button" variant="ghost" onClick={onDone}>
          취소
        </Button>
        <Button type="submit" disabled={!ok}>
          저장
        </Button>
      </div>
      {initial && (
        <button
          type="button"
          onClick={async () => {
            if (!(await confirm({ title: `"${initial.name}" 후보를 지울까?`, confirmLabel: "지우기", tone: "danger" }))) return;
            save.mutate(options.filter((o) => o.id !== initial.id));
            onDone();
          }}
          className="pressable tap-target self-end text-caption text-[var(--color-danger)]"
        >
          후보 지우기
        </button>
      )}
    </form>
  );
}
