import { notFound } from "next/navigation";
import Link from "next/link";
import { getTripById } from "../../actions";
import { EditTripForm } from "./edit-trip-form";

export const metadata = { title: "여행 편집 · gotrip" };

function toIsoDate(d: Date): string {
  // UTC 자정으로 저장된 값. 그 날짜 YYYY-MM-DD 반환.
  return d.toISOString().slice(0, 10);
}

export default async function EditTripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: raw } = await params;
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id)) notFound();

  const trip = await getTripById(id);
  if (!trip) notFound();

  const assignedDayItemCount = trip.days.reduce((n, d) => n + d.items.length, 0);

  return (
    <div className="flex-1 px-5 pt-4 pb-24">
      <div className="flex items-center gap-3 mb-6">
        <Link
          href={`/trips/${trip.id}`}
          aria-label="뒤로"
          className="w-9 h-9 -ml-2 flex items-center justify-center rounded-full text-[color:var(--color-fg-muted)] hover:bg-[color:var(--color-surface)]"
        >
          ←
        </Link>
        <h1 className="text-xl font-bold tracking-tight">여행 편집</h1>
      </div>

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
        }}
      />
    </div>
  );
}
