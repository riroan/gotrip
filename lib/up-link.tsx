"use client";

// 화면 왼쪽 위 ‹ — 바로 전 화면이 거기면 '뒤로', 아니면(링크로 바로 들어옴) 그 주소로.
// 늘 새로 이동하면 방문 기록이 홈→여행→홈→여행… 으로 쌓여, 밀어서 뒤로 갈 때 나온 화면이 또 나왔음.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { stepsBack } from "@/lib/steps-back";

type NavEntry = { url: string | null };
type Nav = { currentEntry: { index: number } | null; entries(): NavEntry[] };

export function useGoUp() {
  const router = useRouter();
  return (href: string) => {
    const nav = (window as { navigation?: Nav }).navigation;
    const n = nav?.currentEntry
      ? stepsBack(
          nav.entries().map((e) => (e.url ? new URL(e.url).pathname : null)),
          nav.currentEntry.index,
          href,
        )
      : 0;
    if (n > 0) window.history.go(-n);
    else router.replace(href);
  };
}

export function UpLink({ href, onClick, ...props }: React.ComponentProps<typeof Link> & { href: string }) {
  const goUp = useGoUp();
  return (
    <Link
      {...props}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        goUp(href);
      }}
    />
  );
}
