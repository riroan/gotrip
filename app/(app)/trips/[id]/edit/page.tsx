import { notFound } from "next/navigation";
import Link from "next/link";
import { getTripById } from "../../actions";
import { EditTripForm } from "./edit-trip-form";
import { iconButtonClass } from "@/components/ui";

export const metadata = { title: "여행 편집 · gotrip" };

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default async function EditTripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ duplicated?: string }>;
}) {
  const { id: raw } = await params;
  const duplicated = (await searchParams).duplicated === "1";
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id)) notFound();

  const trip = await getTripById(id);
  if (!trip) notFound();

  const assignedDayItemCount = trip.days.reduce((n, d) => n + d.items.length, 0);
  // Day 순서별 일정 수 — 기간을 줄일 때 잘리는 일정이 몇 곳인지
  // 숙소 예약의 마지막 체크아웃 날짜 — 기간을 늘렸는데 숙소 예약은 그대로인지 알려 주려고
  const stayCheckout = trip.bookings
    .filter((b) => b.kind === "stay" && b.endAt && b.localTime)
    .map((b) => b.endAt!.toISOString().slice(0, 10))
    .sort()
    .pop() ?? null;
  const days = [...trip.days].sort((a, b) => a.order - b.order);
  const itemsPerDay = days.map((d) => d.items.length);
  // 날짜를 바꿀 때 "이 일정이 어디로 가는지" 보여 줄 보기 하나 — 이름 붙인 날 먼저
  const placeName = new Map(trip.places.map((p) => [p.id, p.alias?.trim() || p.name]));
  const planned = days.map((d) => d.title ?? (d.items[0] ? (placeName.get(d.items[0].placeId) ?? null) : null));
  const pick = days.findIndex((d, i) => i > 0 && !!d.title && planned[i] !== null);
  const at = pick >= 0 ? pick : planned.findIndex((n) => n !== null);
  const sample = at >= 0 ? { order: at, name: planned[at]! } : null;

  return (
    <div className="flex-1 px-5 pt-4 pb-28 max-w-md mx-auto w-full">
      <div className="flex items-center gap-3 mb-8">
        <Link href={`/trips/${trip.id}`} aria-label="뒤로" className={iconButtonClass("md", "-ml-2")}>
          <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
            <path
              d="M15 18l-6-6 6-6"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <h1 className="text-heading font-bold tracking-tight">
          여행 편집
        </h1>
      </div>

      {duplicated && (
        <p
          role="status"
          className="mb-6 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-cyan)_38%,var(--color-line))] bg-[color-mix(in_oklab,var(--color-cyan)_8%,var(--color-surface))] px-4 py-3 text-body-s leading-relaxed"
        >
          <b>복제됐어.</b> 제목과 날짜를 새 여행에 맞게 바꿔줘. 일정은 Day 순서대로 따라가.
        </p>
      )}

      <EditTripForm
        trip={{
          id: trip.id,
          title: trip.title,
          startDate: toIsoDate(trip.startDate),
          endDate: toIsoDate(trip.endDate),
          timezone: trip.timezone,
          coverColor: trip.coverColor,
          dayCount: trip.days.length,
          assignedDayItemCount,
          itemsPerDay,
          titlePerDay: days.map((d) => d.title),
          stayCheckout,
          sample,
        }}
      />
    </div>
  );
}
