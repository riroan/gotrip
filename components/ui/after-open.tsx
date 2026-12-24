"use client";

// 시트의 접힌 아래쪽(스크롤해야 보이는 큰 덩어리)은 시트가 올라온 뒤에 — 누르자마자 뜨게.
import { startTransition, useEffect, useState } from "react";

export function AfterOpen({ children, minHeight }: { children: React.ReactNode; minHeight?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => startTransition(() => setOn(true)), 250);
    return () => window.clearTimeout(t);
  }, []);
  return on ? children : <div aria-hidden style={{ minHeight }} />;
}
