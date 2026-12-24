"use client";

// 열 때만 필요한 시트를 첫 화면 JS 에서 뺌. 화면이 뜬 뒤 미리 받아 두므로(lib/idle-load) 대개 누르는 즉시 열리고,
// 한 번 연 뒤로는 계속 붙여 둠 (닫히는 움직임·적던 것 유지).
import { useEffect, useState, type ComponentType } from "react";
import { idleLoad } from "@/lib/idle-load";
import { useToast } from "@/lib/toast";

/** 만들어 둔 시트들을 받는 함수 — 홈에서도 미리 받게 (warm-trip) */
export const sheetLoads: (() => Promise<unknown>)[] = [];

export function lazySheet<P extends object>(
  load: () => Promise<ComponentType<P>>,
  isOpen: (props: P) => boolean,
  close: (props: P) => void,
) {
  const cache: { sheet: ComponentType<P> | null } = { sheet: null };
  const get = () =>
    load().then((c) => {
      cache.sheet = c;
    });
  sheetLoads.push(get);
  return function LazySheet(props: P) {
    const open = isOpen(props);
    const [seen, setSeen] = useState(open);
    if (open && !seen) setSeen(true);
    const [, redraw] = useState(0);
    const { show } = useToast();
    useEffect(() => idleLoad(get), []);
    const missing = open && !cache.sheet;
    useEffect(() => {
      if (!missing) return;
      let gone = false;
      get().then(
        () => !gone && redraw((n) => n + 1),
        () => {
          if (gone) return;
          // 끊긴 채 처음 여는 시트, 또는 새 버전이 나와 예전 조각이 없어진 때
          close(props);
          show(
            navigator.onLine
              ? { variant: "error", title: "이 창을 못 불러왔어", description: "새 버전이 올라왔을 수 있어", action: { label: "새로고침", onClick: () => window.location.reload() } }
              : { variant: "error", title: "이 창을 못 불러왔어", description: "연결되면 다시 눌러 줘" },
          );
        },
      );
      return () => {
        gone = true;
      };
      // props 는 매번 새로 만들어짐 — 열릴 때 한 번만 받음
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [missing]);
    const Sheet = cache.sheet;
    return seen && Sheet ? <Sheet {...props} /> : null;
  };
}
