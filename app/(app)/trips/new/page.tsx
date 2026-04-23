import Link from "next/link";
import { NewTripForm } from "./new-trip-form";
import { IconButton } from "@/components/ui";

export const metadata = {
  title: "새 여행 · gotrip",
};

export default function NewTripPage() {
  return (
    <div className="flex-1 px-5 pt-4 pb-28 max-w-md mx-auto w-full">
      <div className="flex items-center gap-3 mb-8">
        <Link href="/" aria-label="뒤로" className="-ml-2">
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
          새 여행
        </h1>
      </div>

      <NewTripForm />
    </div>
  );
}
