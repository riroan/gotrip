"use client";

import { usePathname } from "next/navigation";

// Trip 상세(/trips/123)는 자체 헤더(뒤로·제목·편집)가 있어 폰에선 글로벌 헤더가 중복 —
// 768px 미만에서만 숨겨 세로 공간(iPhone 16 Pro 기준 ~100pt) 확보. 데스크탑은 그대로.
// --header-h 를 상태바 높이로 바꾸면 sticky 지도·Today 지도·스크롤 여백이 전부 따라옴.
// 상태바(black-translucent) 뒤로 스크롤 내용이 비치지 않게 불투명 가림막을 깐다.
export function HideOnTripDetail({ children }: { children: React.ReactNode }) {
  if (!/^\/trips\/\d+$/.test(usePathname())) return children;
  return (
    <>
      <style>{`@media (width < 768px), (height <= 500px) and (pointer: coarse) { :root { --header-h: env(safe-area-inset-top); } }`}</style>
      <div
        aria-hidden
        className="md:hidden fixed top-0 inset-x-0 z-30 h-[env(safe-area-inset-top)] bg-[var(--color-app)]"
      />
      {/* md:contents — 래퍼 박스를 없애 header 의 sticky 가 그대로 동작 */}
      <div className="max-md:hidden md:contents">{children}</div>
    </>
  );
}
