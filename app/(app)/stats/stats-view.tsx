"use client";

// 여행 결산 화면 — 숫자 카드 + 단골·가장 큰 지출·분류·여행별. 원화 환산만 클라이언트(환율 훅).
import { UpLink } from "@/lib/up-link";
import Link from "next/link";
import { ChevronLeft, ChartNoAxesColumn } from "lucide-react";
import { EmptyState, iconButtonClass } from "@/components/ui";
import { totalInKrw } from "@/lib/fx";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { formatMoney } from "@/lib/money";
import { formatDayMarker } from "@/lib/trip-helpers";
import { inOneCurrency, type TripStats } from "@/lib/trip-stats";

const CAT: Record<string, string> = { food: "식비", transport: "교통", shopping: "쇼핑", sight: "관광", stay: "숙소", living: "생활", etc: "기타" };
const box = "rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4";
const label = "text-caption font-semibold text-[var(--color-text-3)]";

export function StatsView({ stats }: { stats: TripStats }) {
  const rates = useKrwRates(stats.totals.map(([c]) => c));
  const krw = rates && stats.totals.some(([c]) => c !== "KRW") ? totalInKrw(stats.totals, rates) : null;
  const md = (d: string) => formatDayMarker(d).split(" ")[0];

  if (stats.trips === 0) {
    return (
      <EmptyState
        icon={<ChartNoAxesColumn aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
        title="아직 결산할 여행이 없어"
        description="여행을 다녀오면 날 수·다녀온 곳·쓴 돈이 여기 모여."
        action={
          <Link href="/" className="text-body-s font-semibold text-[var(--color-cyan)]">
            내 여행으로
          </Link>
        }
      />
    );
  }
  const { main } = stats;
  const one = inOneCurrency(stats, rates);
  const cur = one.currency;
  // 원화로 합친 숫자는 환율 어림값
  const money = (v: number) => (cur ? `${stats.totals.length > 1 && krw != null ? "≈ " : ""}${formatMoney(Math.round(v), cur)}` : "");
  const catSum = one.byCat.reduce((a, [, v]) => a + v, 0);

  return (
    <div className="flex-1 px-5 pt-6 pb-28 max-w-md lg:max-w-2xl mx-auto w-full flex flex-col gap-3">
      <div className="flex items-center gap-2 mb-3">
        <UpLink href="/" aria-label="뒤로" className={iconButtonClass("md", "-ml-2")}>
          <ChevronLeft aria-hidden className="w-5 h-5" />
        </UpLink>
        <h1 className="text-heading font-bold tracking-tight">여행 결산</h1>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={box}>
          <div className={label}>여행</div>
          <div className="text-title font-bold tabular-nums">{stats.trips}번</div>
          <div className="text-body-s text-[var(--color-text-2)] tabular-nums">모두 {stats.days}일</div>
        </div>
        <div className={box}>
          <div className={label}>장소</div>
          <div className="text-title font-bold tabular-nums">{stats.places}곳</div>
          {stats.visited > 0 && <div className="text-body-s text-[var(--color-text-2)] tabular-nums">다녀옴 체크 {stats.visited}</div>}
        </div>
      </div>

      {stats.totals.length > 0 && (
        <div className={box}>
          <div className={label}>쓴 돈 · {stats.count}건</div>
          <div className="text-title font-bold tabular-nums">{stats.totals.map(([c, v]) => formatMoney(v, c)).join(" · ")}</div>
          {krw != null && <div className="text-body-s text-[var(--color-text-2)] tabular-nums">≈ {formatMoney(krw, "KRW")} · 지금 환율로</div>}
          {main && stats.spendDays > 0 && (
            <div className="text-body-s text-[var(--color-text-2)] tabular-nums">
              하루 평균 {formatMoney(Math.round(stats.totals[0][1] / stats.spendDays), main)}
            </div>
          )}
        </div>
      )}

      {stats.regulars.length > 0 && (
        <div className={box}>
          <div className={label}>단골</div>
          <ol className="mt-1">
            {stats.regulars.map((r, i) => (
              <li key={r.name} className="flex items-baseline gap-2 py-1 border-t border-[var(--color-line)] first:border-t-0">
                <span className="w-4 text-micro font-mono text-[var(--color-text-4)]">{i + 1}</span>
                <span className="flex-1 min-w-0 truncate font-semibold">{r.name}</span>
                <span className="shrink-0 text-body-s text-[var(--color-text-2)] tabular-nums">
                  {r.count}번{r.trips > 1 && ` · 여행 ${r.trips}번에서`}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {one.biggest && (
        <div className={box}>
          <div className={label}>가장 큰 지출</div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 line-clamp-2 font-semibold">{one.biggest.name ?? CAT[one.biggest.category ?? "etc"] ?? "기타"}</span>
            <span className="shrink-0 font-bold tabular-nums">{formatMoney(one.biggest.amount, one.biggest.currency)}</span>
          </div>
          <div className="text-body-s text-[var(--color-text-2)] truncate">{one.biggest.trip}</div>
        </div>
      )}

      {one.priciest && (
        <div className={box}>
          <div className={label}>가장 많이 쓴 여행</div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 line-clamp-2 font-semibold">{one.priciest.title}</span>
            <span className="shrink-0 font-bold tabular-nums">{money(one.priciest.spent)}</span>
          </div>
          {one.priciestPerDay && one.priciestPerDay.id !== one.priciest.id && (
            <div className="text-body-s text-[var(--color-text-2)] truncate tabular-nums">
              하루 기준으론 {one.priciestPerDay.title} · {money(one.priciestPerDay.perDay)}
            </div>
          )}
        </div>
      )}

      {catSum > 0 && (
        <div className={box}>
          <div className={label}>어디에 썼나 · {cur}</div>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {one.byCat.map(([c, v]) => (
              <li key={c} className="text-body-s">
                <div className="flex justify-between gap-3 tabular-nums">
                  <span>{CAT[c] ?? "기타"}</span>
                  <span className="text-[var(--color-text-2)]">
                    {formatMoney(Math.round(v), cur ?? "JPY")} · {Math.round((v / catSum) * 100)}%
                  </span>
                </div>
                <div aria-hidden className="mt-0.5 h-1.5 rounded-full bg-[var(--color-elevated)]">
                  <div className="h-full rounded-full bg-[var(--color-cyan)]" style={{ width: `${(v / catSum) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={box}>
        <div className={label}>여행별</div>
        <ul className="mt-1">
          {one.perTrip.map((t, i) => {
            const year = t.startDate.slice(0, 4);
            const y = stats.years.find((x) => String(x.year) === year);
            const first = i === 0 || one.perTrip[i - 1].startDate.slice(0, 4) !== year;
            return (
              <li key={t.id}>
                {first && y && (
                  <div className="pt-2 pb-0.5 text-micro font-mono text-[var(--color-text-4)] tabular-nums">
                    {year} · {y.trips}번 · {y.days}일
                  </div>
                )}
                {/* 날짜는 이름 아래 줄에 — 한 줄에 다 넣으면 좁은 폰에서 여행 이름이 "오사카…" 로 잘림 */}
                <Link href={`/trips/${t.id}`} className="pressable flex items-center gap-2 py-1.5 border-t border-[var(--color-line)]">
                  <span className="flex-1 min-w-0">
                    <span className="line-clamp-2 leading-snug">{t.title}</span>
                    <span className="block text-micro text-[var(--color-text-3)] tabular-nums">
                      {md(t.startDate)}–{md(t.endDate)} · {t.days}일
                    </span>
                  </span>
                  {t.spent > 0 && <span className="shrink-0 text-body-s tabular-nums">{money(t.spent)}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
