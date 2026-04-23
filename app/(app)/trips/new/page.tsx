import Link from "next/link";
import { NewTripForm } from "./new-trip-form";

export const metadata = {
  title: "새 여행 · gotrip",
};

export default function NewTripPage() {
  return (
    <div className="flex-1 px-5 pt-4 pb-28">
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/"
          aria-label="뒤로"
          className="w-9 h-9 -ml-2 flex items-center justify-center rounded-full text-[color:var(--color-fg-muted)] hover:bg-[color:var(--color-surface)]"
        >
          ←
        </Link>
        <h1 className="text-xl font-bold tracking-tight">새 여행</h1>
      </div>

      <NewTripForm />
    </div>
  );
}
