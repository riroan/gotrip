"use client";

// 예약번호·편명 탭 → 클립보드 복사. 체크인 카운터·항공사 앱에 바로 붙여넣기.
import { useToast } from "@/lib/toast";
import { shortAddress } from "@/lib/place-label";
import { cn } from "@/lib/utils";

export function CopyCode({ code, className }: { code: string; className?: string }) {
  const { show } = useToast();
  async function copy(e: React.MouseEvent) {
    // 카드 본체 click(편집 시트 열기)과 분리
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      show({ variant: "success", title: "복사됨", description: code, duration: 1800 });
    } catch {
      show({ variant: "error", title: "복사 실패", description: "길게 눌러 직접 복사해줘" });
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`${code} 복사`}
      className={cn(
        "pressable tap-target inline-flex items-center gap-1 px-1.5 py-0.5 -mx-1.5 -my-0.5 rounded-[var(--radius-xs)]",
        "font-mono whitespace-nowrap select-text hover:bg-[var(--color-elevated)] transition-colors",
        className,
      )}
    >
      {code}
      <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3 opacity-70" aria-hidden>
        <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="2" />
        <path d="M5 15V5a2 2 0 0 1 2-2h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

// 예약 장소(숙소 주소·역 이름 등) → 지도 앱 검색. 항공편의 "ICN → NRT" 같은 구간 표기는
// 검색해도 의미 없어 숙소·교통만.
export function LocationLink({
  location,
  kind,
  className,
}: {
  location: string;
  kind: string;
  className?: string;
}) {
  if (kind === "flight") return <span className={cn("truncate", className)}>{location}</span>;
  const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      aria-label={`${location} 지도에서 보기`}
      className={cn(
        // truncate 가 tap-target 의 ::after 를 잘라서 안쪽 여백으로 넓힘
        "py-2 -my-2 truncate underline decoration-dotted underline-offset-2 hover:text-[var(--color-text)]",
        className,
      )}
    >
      {shortAddress(location)}
    </a>
  );
}
