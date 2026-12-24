"use client";

// 여행 전체 찾기 시트 — 장소·예약·살 것·경비·메모·현지 가이드를 한 번에 (lib/trip-search).
// 고르면 그 탭의 그 항목으로 이동(onPick), 메모는 바로 복사, 회화는 화면 가득 크게.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  History,
  ListChecks,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Plus,
  Search,
  ShoppingBasket,
  X,
} from "lucide-react";
import { DraggableSheet, chipClass } from "@/components/ui";
import { useCreatePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { busyAreas } from "@/lib/areas";
import { hasSpot } from "@/lib/city-spots";
import { haptic } from "@/lib/haptic";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { formatBookingTime } from "@/lib/booking-time";
import { localGuideFor } from "@/lib/local-guide";
import { formatMoney } from "@/lib/money";
import { useToast } from "@/lib/toast";
import { searchExtras, type ExtraInfo } from "@/lib/search-extra";
import { searchTrip } from "@/lib/trip-search";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { askFor, buyHits } from "@/lib/buy-words";
import { nearbyUrl, shopKinds } from "@/lib/shop-kinds";
import { garbageCity, garbageHits } from "@/lib/garbage";
import { speak, useCanSpeak } from "@/lib/speak";
import { HotelIcon, PlaneIcon, ReserveIcon, TrainIcon } from "./booking-icons";
import { GarbageRows } from "./garbage-lookup";
import { AddressScreen } from "./show-address";
import { copyValueOf, isPhone } from "./trip-notes";

export type SearchPick =
  | { kind: "day"; idx: number }
  | { kind: "place"; id: number }
  | { kind: "booking"; id: number }
  | { kind: "check"; id: number }
  | { kind: "expense"; query: string };

const BOOKING_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  flight: PlaneIcon,
  stay: HotelIcon,
  activity: ReserveIcon,
};

function parseRecent(raw: string | null | undefined): string[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export default function TripSearchSheet({
  trip,
  open,
  onOpenChange,
  onPick,
}: {
  trip: TripDetail;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (pick: SearchPick) => void;
}) {
  const [q, setQ] = useState("");
  // 목록이 길어도 글자 입력이 밀리지 않게
  const dq = useDeferredValue(q);
  const guide = useMemo(() => localGuideFor(trip.timezone), [trip.timezone]);
  const extras = useMemo(() => searchExtras(trip), [trip]);
  const res = useMemo(() => searchTrip(trip, dq, guide, 8, extras), [trip, dq, guide, extras]);
  const garbage = useMemo(() => (trip.timezone === "Asia/Tokyo" ? garbageHits(dq) : []), [trip.timezone, dq]);
  // 살 물건 이름 — '살 것'에 적지 않아도 일본어로 바로 물어보게
  const buy = useMemo(() =>
      // 회화에 같은 말("감기약 있나요?")이 이미 나왔으면 빼고
      trip.timezone === "Asia/Tokyo" ? buyHits(dq).filter((w) => !res.phrases.some((p) => p.local === askFor(w).local)) : [], [trip.timezone, dq, res.phrases]);
  const kinds = useMemo(() => (trip.timezone === "Asia/Tokyo" ? shopKinds(dq) : []), [trip.timezone, dq]);
  const found = res.total + garbage.length + buy.length + kinds.length;
  const areas = useMemo(() => busyAreas(trip.places.flatMap((p) => (p.category !== "stay" && p.lat != null && p.lng != null ? [{ lat: p.lat, lng: p.lng }] : [])), 8), [trip.places]);
  const canSpeak = useCanSpeak();
  const [shown, setShown] = useState<{ local: string; reading: string } | null>(null);
  const [recentRaw, setRecentRaw] = useLocalStorageString(`gotrip:search-recent:${trip.id}`);
  const recent = parseRecent(recentRaw);
  const inputRef = useRef<HTMLInputElement>(null);
  const { show } = useToast();

  useEffect(() => {
    if (!open) return;
    // 시트가 그려진 다음 — 누를 때 미리 띄운 키보드(primeKeyboard)를 이어받음
    const t = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    }, 50);
    return () => window.clearTimeout(t);
  }, [open]);

  const remember = () => {
    const k = q.trim();
    if (k) setRecentRaw(JSON.stringify([k, ...recent.filter((r) => r !== k)].slice(0, 6)));
  };
  const pick = (p: SearchPick) => {
    remember();
    onOpenChange(false);
    onPick(p);
  };
  async function copyNote(line: string) {
    remember();
    const value = copyValueOf(line);
    try {
      await navigator.clipboard.writeText(value);
      show({ variant: "success", title: "복사했어", description: value });
    } catch {
      show({ variant: "error", title: "복사 실패" });
    }
  }
  function pickFirst() {
    if (res.days[0]) pick({ kind: "day", idx: res.days[0].idx });
    else if (res.places[0]) pick({ kind: "place", id: res.places[0].placeId });
    else if (res.bookings[0]) pick({ kind: "booking", id: res.bookings[0].bookingId });
    else if (res.checks[0]) pick({ kind: "check", id: res.checks[0].checkId });
    else if (res.expenses[0]) pick({ kind: "expense", query: res.expenses[0].query });
    // 메모·회화만 있으면 키보드를 내려 결과가 다 보이게
    else inputRef.current?.blur();
  }

  const typed = dq.trim().length > 0;
  return (
    <DraggableSheet open={open} onOpenChange={onOpenChange} title="찾기" srDescription="이 여행의 장소·예약·경비·메모와 현지 가이드에서 찾기">
      {/* 결과 수에 따라 시트가 오르내리며 입력칸이 움직이지 않게 높이를 넉넉히 */}
      <div className="min-h-[calc(92dvh-6rem)] pb-4">
        <div className="sticky top-0 z-10 -mx-5 px-5 pt-3 pb-3 bg-[var(--color-overlay)]">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-3)]" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  pickFirst();
                }
              }}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              placeholder="라멘, 와이파이, 우메다 맛집…"
              aria-label="여행에서 찾기"
              className="w-full h-12 pl-9 pr-11 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-body outline-none focus:border-[var(--color-cyan)]"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  inputRef.current?.focus();
                }}
                aria-label="지우기"
                className="pressable absolute right-0.5 top-0.5 w-11 h-11 inline-flex items-center justify-center text-[var(--color-text-3)]"
              >
                <X aria-hidden className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {!typed ? (
          <div className="flex flex-col gap-4">
            {recent.length > 0 && (
              <section aria-label="최근 찾은 말">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-caption font-semibold text-[var(--color-text-2)]">
                    <History aria-hidden className="w-4 h-4" />
                    최근 찾은 말
                  </h3>
                  <button type="button" onClick={() => setRecentRaw("[]")} className="pressable tap-target text-micro text-[var(--color-text-3)] px-1">
                    지우기
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recent.map((r) => (
                    <button key={r} type="button" onClick={() => setQ(r)} className={cn(chipClass(false), "max-w-full")}>
                      <span className="truncate">{r}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {areas.length > 1 && (
              <section aria-label="동네로 찾기">
                <h3 className="mb-2 flex items-center gap-1.5 text-caption font-semibold text-[var(--color-text-2)]">
                  <MapPin aria-hidden className="w-4 h-4" />
                  그 동네에 저장해 둔 곳
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {areas.map((a) => (
                    <button key={a.name} type="button" onClick={() => setQ(a.name)} className={chipClass(false)}>
                      {a.name}
                    </button>
                  ))}
                </div>
              </section>
            )}
            <p className="text-caption text-[var(--color-text-3)] leading-relaxed">
              장소 이름·주소·메모, 예약 번호, 살 것, 경비, 여행 메모{guide ? ", 회화·생활 정보" : ""}{trip.timezone === "Asia/Tokyo" && ", 살 물건의 일본어 이름, 근처 가게(미용실·치과·노래방)"}까지 한 번에 찾아.
            </p>
          </div>
        ) : found === 0 ? (
          <p role="status" className="py-8 text-center text-body-s text-[var(--color-text-3)]">
            ‘{dq.trim()}’ — 찾은 게 없어
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <span role="status" className="sr-only">
              {found}개 찾음
            </span>
            {/* 메모(와이파이 비번·도어락)는 급할 때 찾는 것 — 맨 위 */}
            <Group title="여행 메모" show={res.notes.length > 0}>
              {res.notes.map((n) => {
                const value = copyValueOf(n.line);
                return (
                  <li key={n.line} className="flex items-stretch gap-1.5">
                    <button type="button" onClick={() => void copyNote(n.line)} aria-label={`${n.line} 복사`} className={rowClass("flex-1 min-w-0")}>
                      <Copy aria-hidden className={iconClass} />
                      <span className="flex-1 min-w-0 break-words text-body-s">{n.line}</span>
                    </button>
                    {isPhone(value) && (
                      <a
                        href={`tel:${value.replace(/[^\d+]/g, "")}`}
                        aria-label={`${value} 전화`}
                        className="pressable shrink-0 w-12 inline-flex items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line)] text-[var(--color-cyan)]"
                      >
                        <Phone aria-hidden className="w-4 h-4" />
                      </a>
                    )}
                  </li>
                );
              })}
            </Group>
            <Group title="날" show={res.days.length > 0}>
              {res.days.map((d) => (
                <Row key={d.idx} onClick={() => pick({ kind: "day", idx: d.idx })} Icon={CalendarDays} title={d.title ?? formatDayMarker(d.date)} sub={[d.title && formatDayMarker(d.date), d.places.slice(0, 3).join(", ") || "아직 비어 있음"].filter(Boolean).join(" · ")} right={`D${d.idx + 1}`} />
              ))}
            </Group>
            <Group title="장소" show={res.places.length > 0}>
              {res.places.map((p) => (
                <Row
                  key={p.placeId}
                  onClick={() => pick({ kind: "place", id: p.placeId })}
                  Icon={MapPin}
                  title={p.title}
                  sub={p.sub}
                  right={
                    <span className="inline-flex items-center gap-1 font-mono">
                      {p.visited && <Check aria-label="다녀옴" className="w-3.5 h-3.5 text-[var(--color-cyan)]" />}
                      {/* 매일 가는 슈퍼는 Day 스무 개 — 앞 셋만 */}
                      {p.days.length === 0 ? "미정" : `D${p.days.slice(0, 3).join("·")}${p.days.length > 3 ? ` 외 ${p.days.length - 3}` : ""}`}
                    </span>
                  }
                />
              ))}
            </Group>
            <Group title="예약" show={res.bookings.length > 0}>
              {res.bookings.map((b) => (
                <Row
                  key={b.bookingId}
                  onClick={() => pick({ kind: "booking", id: b.bookingId })}
                  Icon={BOOKING_ICON[b.kind] ?? TrainIcon}
                  title={b.title}
                  sub={[formatBookingTime(b.booking.startAt, b.booking.localTime), b.sub].filter(Boolean).join(" · ")}
                />
              ))}
            </Group>
            <Group title="준비물 · 살 것" show={res.checks.length > 0}>
              {res.checks.map((c) => (
                <Row
                  key={c.checkId}
                  onClick={() => pick({ kind: "check", id: c.checkId })}
                  Icon={c.buy ? ShoppingBasket : ListChecks}
                  title={c.text}
                  dim={c.done}
                  right={c.done ? "완료" : null}
                />
              ))}
            </Group>
            <Group title="경비" show={res.expenses.length > 0}>
              {res.expenses.map((e) => (
                <Row
                  key={e.title}
                  onClick={() => pick({ kind: "expense", query: e.query })}
                  Icon={Banknote}
                  title={e.title}
                  sub={e.count > 1 ? `${e.count}번 · 마지막 ${formatDayMarker(`${e.lastDate}T00:00:00Z`)}` : formatDayMarker(`${e.lastDate}T00:00:00Z`)}
                  right={<span className="font-semibold text-[var(--color-text)]">{e.totals.map(([c, s]) => formatMoney(s, c)).join(" · ")}</span>}
                />
              ))}
            </Group>
            <Group title="근처에서 찾기 — 구글 지도에 일본어로" show={kinds.length > 0}>
              {kinds.map((k) => (
                <li key={k.ja}>
                  <a href={nearbyUrl(k.ja)} target="_blank" rel="noopener noreferrer" onClick={remember} className={rowClass("w-full")}>
                    <Navigation aria-hidden className={iconClass} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-body-s">{k.ko}</span>
                      <span className="block text-caption text-[var(--color-text-3)]">
                        <span lang="ja">{k.ja}</span> · {k.reading}
                      </span>
                    </span>
                    <ExternalLink aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                  </a>
                </li>
              ))}
            </Group>
            <Group title={`${guide?.country ?? "현지"} 회화·글자`} show={res.phrases.length > 0}>
              {res.phrases.map((p) => (
                <Row
                  key={p.local}
                  onClick={() => {
                    remember();
                    setShown(p);
                  }}
                  Icon={MessageCircle}
                  title={p.ko}
                  sub={<span lang={guide?.lang}>{p.local}</span>}
                />
              ))}
            </Group>
            <Group title="가게에서 물어보기" show={buy.length > 0}>
              {buy.map((w) => (
                <Row
                  key={w.ja}
                  onClick={() => {
                    remember();
                    setShown(askFor(w));
                  }}
                  Icon={ShoppingBasket}
                  title={w.ko}
                  sub={
                    <>
                      <span lang="ja">{w.ja}</span> {w.reading}
                    </>
                  }
                />
              ))}
            </Group>
            <Group title={res.infos.every((x) => x.spot) ? "명소·행사" : res.infos.some((x) => x.spot) ? "생활 정보·명소" : "생활 정보"} show={res.infos.length > 0}>
              {res.infos.map((it, i) => (
                // 하나만 나왔으면 펼친 채로 — 어차피 그걸 찾은 것
                <li key={`${i}|${it.title}|${found === 1}`}>
                  {/* 가이드로 넘어가지 않고 그 자리에서 읽기 */}
                  <details open={found === 1 || undefined} className="group rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
                    <summary className="pressable cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-3 px-3 py-2.5 min-h-12">
                      {it.spot ? <MapPin aria-hidden className={iconClass} /> : <BookOpen aria-hidden className={iconClass} />}
                      <span className="flex-1 min-w-0 text-body-s">
                        {it.title}
                        {it.spot && <span className="block truncate text-caption text-[var(--color-text-3)] group-open:hidden">{it.body}</span>}
                      </span>
                      <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-90" />
                    </summary>
                    <p className="px-3 pb-3 text-caption text-[var(--color-text-2)] leading-relaxed whitespace-pre-line">{it.body}</p>
                    {it.spot && <SpotButtons trip={trip} spot={it.spot} />}
                    {it.tel && (
                      <div className="px-3 pb-3 flex flex-wrap gap-1.5">
                        {it.tel.map((t) => (
                          <a
                            key={t.number}
                            href={`tel:${t.number.replace(/[^\d+]/g, "")}`}
                            className="pressable inline-flex items-center gap-1.5 h-10 px-3 rounded-full bg-[var(--color-elevated)] border border-[var(--color-line-2)] text-caption font-semibold"
                          >
                            <Phone aria-hidden className="w-3.5 h-3.5 text-[var(--color-cyan)]" />
                            {t.label} <span className="font-mono text-[var(--color-text-3)]">{t.number}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </details>
                </li>
              ))}
            </Group>
            {garbage.length > 0 && (
              <section aria-label="버리는 법">
                <h3 className="mb-1.5 text-caption font-semibold text-[var(--color-text-3)]">버리는 법 — 동네마다 달라, 안내문이 먼저</h3>
                <div className="px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]">
                  <GarbageRows list={garbage} notes={trip.notes} timezone={trip.timezone} city={garbageCity(trip)} />
                </div>
              </section>
            )}
          </div>
        )}
      </div>
      <AddressScreen
        open={shown != null}
        onOpenChange={(v) => !v && setShown(null)}
        name={shown?.local ?? ""}
        address={shown?.reading ?? null}
        lang={guide?.lang}
        onSpeak={canSpeak && shown && guide ? () => speak(shown.local, guide.lang) : undefined}
      />
    </DraggableSheet>
  );
}

/** 명소·행사 — 지도로 보거나 '날짜 미정' 장소로 담기 */
function SpotButtons({ trip, spot }: { trip: TripDetail; spot: NonNullable<ExtraInfo["spot"]> }) {
  const create = useCreatePlace(trip.id);
  const { show } = useToast();
  const has = hasSpot({ ...spot }, trip.places);
  const chip = "pressable inline-flex items-center gap-1.5 h-10 px-3 rounded-full bg-[var(--color-elevated)] border border-[var(--color-line-2)] text-caption font-semibold";
  return (
    <div className="px-3 pb-3 flex flex-wrap gap-1.5">
      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(spot.ja)}`} target="_blank" rel="noopener noreferrer" className={chip}>
        <MapPin aria-hidden className="w-3.5 h-3.5 text-[var(--color-cyan)]" />
        구글 지도
      </a>
      <button
        type="button"
        disabled={has}
        onClick={() => {
          haptic();
          create.mutate({ name: spot.name, address: spot.ja, lat: spot.lat, lng: spot.lng, category: spot.category, notes: spot.notes });
          show({ variant: "success", title: "담았어 — 날짜 미정", description: spot.name });
        }}
        className={chip}
      >
        {has ? <Check aria-hidden className="w-3.5 h-3.5" /> : <Plus aria-hidden className="w-3.5 h-3.5 text-[var(--color-cyan)]" />}
        {has ? "담겨 있어" : "담기"}
      </button>
    </div>
  );
}

const iconClass = "w-4 h-4 shrink-0 text-[var(--color-text-3)]";
const rowClass = (extra?: string) =>
  cn(
    "pressable w-full text-left flex items-center gap-3 px-3 py-2.5 min-h-12 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]",
    extra,
  );

function Group({ title, show, children }: { title: string; show: boolean; children: React.ReactNode }) {
  if (!show) return null;
  return (
    <section aria-label={title}>
      <h3 className="mb-1.5 text-caption font-semibold text-[var(--color-text-3)]">{title}</h3>
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </section>
  );
}

function Row({
  onClick,
  Icon,
  title,
  sub,
  right,
  dim,
}: {
  onClick: () => void;
  Icon: React.ComponentType<{ className?: string }>;
  title: string;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  dim?: boolean;
}) {
  return (
    <li>
      <button type="button" onClick={onClick} className={rowClass()}>
        <Icon className={iconClass} />
        <span className="flex-1 min-w-0">
          <span className={cn("block truncate text-body-s", dim && "text-[var(--color-text-3)]")}>{title}</span>
          {sub && <span className="block truncate text-micro text-[var(--color-text-3)]">{sub}</span>}
        </span>
        {right && <span className="shrink-0 text-micro text-[var(--color-text-3)] tabular-nums">{right}</span>}
      </button>
    </li>
  );
}
