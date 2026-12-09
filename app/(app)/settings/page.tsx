import { iconButtonClass } from "@/components/ui";
import Link from "next/link";
import { currentSession } from "@/lib/auth-server";
import { SettingsForms } from "./settings-forms";

export default async function SettingsPage() {
  const email = (await currentSession())?.email ?? "";
  return (
    <div className="flex-1 px-5 pt-6 pb-28 max-w-md mx-auto w-full">
      <div className="flex items-center gap-2 mb-6">
        <Link href="/" aria-label="뒤로" className={iconButtonClass("md", "-ml-2")}>
          <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
            <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <h1 className="text-heading font-bold tracking-tight">설정</h1>
      </div>
      <p className="text-caption text-[var(--color-text-3)] mb-6">
        로그인 계정 <span className="text-[var(--color-text-2)]">{email}</span>
      </p>
      <SettingsForms email={email} />
    </div>
  );
}
