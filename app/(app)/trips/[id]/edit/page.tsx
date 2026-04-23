import { notFound } from "next/navigation";
import Link from "next/link";
import { getTripById } from "../../actions";
import { EditTripForm } from "./edit-trip-form";
import { IconButton } from "@/components/ui";

export const metadata = { title: "여행 편집 · gotrip" };

function toIsoDate(d: Date): string {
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
    <div className="flex-1 px-5 pt-4 pb-28 max-w-md mx-auto w-full">
      <div className="flex items-center gap-3 mb-8">
        <Link href={`/trips/${trip.id}`} className="-ml-2">
          <IconButton label="뒤로" size="md">
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
              <path
                d="M15 18l-6-6 6-6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </IconButton>
        </Link>
        <h1 className="text-[var(--text-heading)] font-bold tracking-tight">
          여행 편집
        </h1>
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
