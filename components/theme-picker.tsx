"use client";

// 화면 테마 — 다크(기본) / 라이트(햇빛 아래 가독성) / 자동(기기 설정 따름). 이 기기에 저장.
// 첫 페인트 전 적용은 app/layout.tsx 의 THEME_SCRIPT 가 같은 키로 함.
import { useSyncExternalStore } from "react";
import { Moon, Sun, SunMoon } from "lucide-react";
import { chipClass } from "@/components/ui";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { cn } from "@/lib/utils";

type Theme = "dark" | "light" | "auto";
const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: "dark", label: "다크", Icon: Moon },
  { value: "light", label: "라이트", Icon: Sun },
  { value: "auto", label: "자동", Icon: SunMoon },
];

function apply(theme: Theme) {
  const d = document.documentElement;
  d.dataset.theme = theme;
  const light = theme === "light" || (theme === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#f5f7fb" : "#0a111e");
}

export function ThemePicker() {
  const [raw, setRaw] = useLocalStorageString("gotrip:theme");
  const current: Theme = raw === "light" || raw === "auto" ? raw : "dark";
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label="화면 테마">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={current === value}
          onClick={() => {
            setRaw(value);
            apply(value);
          }}
          className={cn(chipClass(current === value), "inline-flex items-center gap-1.5 h-10 px-3.5")}
        >
          <Icon aria-hidden className="w-4 h-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

// 지금 라이트로 보이는지 — 지도처럼 CSS 변수로 못 바꾸는 곳(Google 지도 colorScheme)이 따라오게.
// '자동'이면 아이폰이 다크↔라이트로 바뀌는 순간도 구독.
const MQ = "(prefers-color-scheme: light)";
function subscribeScheme(cb: () => void) {
  const m = window.matchMedia(MQ);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
export function useLightTheme(): boolean {
  const [raw] = useLocalStorageString("gotrip:theme");
  const systemLight = useSyncExternalStore(
    subscribeScheme,
    () => window.matchMedia(MQ).matches,
    () => false,
  );
  return raw === "light" || (raw === "auto" && systemLight);
}
