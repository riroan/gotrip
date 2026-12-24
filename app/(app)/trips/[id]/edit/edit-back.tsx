"use client";

// 여행 편집의 뒤로 — 고친 게 있으면 저장할지 먼저 물어봄 (폼이 data-dirty 로 알려 줌)
import Link from "next/link";
import { useRouter } from "next/navigation";
import { iconButtonClass, useConfirm } from "@/components/ui";

export function EditBack({ href, children }: { href: string; children: React.ReactNode }) {
  const router = useRouter();
  const confirm = useConfirm();
  return (
    <Link
      href={href}
      aria-label="뒤로"
      className={iconButtonClass("md", "-ml-2")}
      onClick={async (e) => {
        const form = document.querySelector<HTMLFormElement>("form[data-dirty]");
        if (!form) return;
        e.preventDefault();
        const ok = await confirm({ title: "고친 걸 저장할까?", description: "아직 저장 안 한 게 있어.", confirmLabel: "저장", cancelLabel: "저장 안 함" });
        if (ok) form.requestSubmit();
        else if (ok === false) router.push(href);
      }}
    >
      {children}
    </Link>
  );
}
