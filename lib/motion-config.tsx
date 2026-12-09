"use client";

import { MotionConfig } from "motion/react";

// iOS "동작 줄이기" 를 켠 사용자에겐 motion(JS) 애니메이션도 끔 — CSS 애니메이션은 globals.css 가 처리.
export function ReducedMotion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
