"use client";

// 모바일 터치 전용 swipe-to-reveal-actions 래퍼.
// - 좌측 swipe → 우측에 action 패널 노출 (iOS Mail / Linear 패턴)
// - 데스크탑(마우스/펜)은 기존 click/hover 그대로 — pointerType==="touch" 만 swipe
// - touch-action: pan-y 로 세로 스크롤은 브라우저, 가로는 JS
// - 8px 임계 이전엔 가로/세로 미결정, 이후 한쪽으로 lock
// - 절반 넘으면 open 으로 snap, 외부 탭하면 close
// - open 중 콘텐츠 click → close + suppress (네비게이션 방지)
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

type Props = {
  children: ReactNode;
  // 우측 action 영역 — 보통 destructive 버튼 1개. SwipeRow 가 width 강제.
  actions: ReactNode;
  actionWidth?: number; // px. 기본 88
  // open 시 foreground 가 action 위로 덮는 px (보통 항목 radius 만큼).
  // 카드의 둥근 우측 모서리가 action 좌측을 살짝 덮어 시각적 각/틈 제거.
  overlap?: number;
  className?: string;
};

export function SwipeRow({
  children,
  actions,
  actionWidth = 88,
  overlap = 0,
  className,
}: Props) {
  const fgRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const startX = useRef(0);
  const startY = useRef(0);
  const startOffset = useRef(0);
  const currentOffset = useRef(0);
  const decided = useRef<"horizontal" | "vertical" | null>(null);
  const dragging = useRef(false);

  // 상시 will-change: transform 은 iOS Safari 에서 카드를 GPU 합성 레이어로 강제 승격시켜
  // sticky 형제(낮은 z-index 라도) 위로 올라가 보이게 만든다 — Plan 탭의 sticky 미니지도 위를
  // 카드가 가리는 사례. 인터랙션 시점에만 켜고, snap 끝나면 끔.
  const [interacting, setInteracting] = useState(false);

  function applyTransform(x: number, animated: boolean) {
    const el = fgRef.current;
    if (!el) return;
    el.style.transition = animated
      ? "transform var(--duration-standard) var(--ease-out)"
      : "none";
    el.style.transform = `translateX(${x}px)`;
    currentOffset.current = x;
  }

  // open 시 실제 노출 거리 = actionWidth - overlap (foreground 끝이 action 좌측을 overlap 만큼 덮음)
  const openDistance = Math.max(0, actionWidth - overlap);

  function snapTo(target: 0 | -1) {
    if (target === 0) {
      applyTransform(0, true);
      setOpen(false);
      // 닫히는 동안엔 삭제 패널이 보여야 함 (아래 visibility) — 트랜지션 뒤에 숨김
      setInteracting(true);
      window.setTimeout(() => setInteracting(false), 240);
    } else {
      applyTransform(-openDistance, true);
      setOpen(true);
    }
  }

  // 외부 탭 시 닫기
  useEffect(() => {
    if (!open) return;
    const onDocPointer = (e: globalThis.PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (!root.contains(e.target as Node)) snapTo(0);
    };
    document.addEventListener("pointerdown", onDocPointer, { capture: true });
    return () =>
      document.removeEventListener("pointerdown", onDocPointer, {
        capture: true,
      });
    // snapTo 는 ref 만 만지므로 deps 에 안 넣음
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "touch") return;
    // 자식이 [data-no-swipe] 면 swipe 발동 안 함 (grip 핸들·메뉴 트리거 등 다른 제스처와 충돌 방지)
    const target = e.target as HTMLElement;
    if (target.closest("[data-no-swipe]")) return;
    startX.current = e.clientX;
    startY.current = e.clientY;
    startOffset.current = currentOffset.current;
    dragging.current = true;
    decided.current = null;
    setInteracting(true);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging.current || e.pointerType !== "touch") return;
    const dx = e.clientX - startX.current;
    const dy = e.clientY - startY.current;
    if (decided.current == null) {
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (adx < 8 && ady < 8) return;
      decided.current = adx > ady ? "horizontal" : "vertical";
    }
    if (decided.current !== "horizontal") return;
    // 클램프: 음수만 허용 (왼쪽으로만), 약간의 over-swipe(20px)
    const next = Math.min(0, Math.max(-actionWidth - 20, startOffset.current + dx));
    applyTransform(next, false);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!dragging.current || e.pointerType !== "touch") return;
    dragging.current = false;
    if (decided.current === "horizontal") {
      // open 거리의 절반 넘으면 open 으로 snap
      snapTo(currentOffset.current < -openDistance / 2 ? -1 : 0);
    }
    decided.current = null;
    // snap 트랜지션이 끝난 뒤 will-change 해제 — 너무 일찍 끄면 트랜지션 중 깜빡임.
    window.setTimeout(() => setInteracting(false), 240);
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        // 기본 radius 는 lg. 호출자가 className 으로 override 가능 (chip 은 pill).
        "relative overflow-hidden rounded-[var(--radius-lg)]",
        className,
      )}
    >
      {/* 우측 action 영역 — fg 가 translate 로 비켜야 보임.
          자체 우측 rounded(부모 inherit) + overflow-hidden 으로 자신이 직접 클립 →
          fg transform 으로 부모 overflow-hidden 이 일부 환경에서 새도 빨간 bg 가
          모서리 밖으로 삐져나오지 않음. */}
      <div
        className="absolute inset-y-0 right-0 flex items-stretch overflow-hidden
                   [border-top-right-radius:inherit] [border-bottom-right-radius:inherit]"
        // 닫혀 있을 땐 아예 안 그림 — 카드 테두리가 반투명이라 뒤의 빨간 패널이 테두리를 따라 비쳐 보였음
        style={{ width: actionWidth, visibility: open || interacting ? "visible" : "hidden" }}
        // 닫혀 있을 땐 숨긴 삭제 버튼이 탭(키보드) 포커스도 받지 않게 — aria-hidden 만으로는 포커스됨.
        // 키보드 사용자는 편집 시트의 삭제를 씀.
        aria-hidden={!open}
        inert={!open}
      >
        {actions}
      </div>

      {/* 전경 — translateX 로 좌측 슬라이드.
          relative 필수: 정적(static) 자식은 positioned(absolute) 형제보다 먼저 페인트됨 →
          actions 패널이 항상 전경 위로 새어나와 trash 가 그냥 보이는 버그. relative 로 만들어
          positioned 페인팅 단계에 합류하면 DOM 순서상 actions 다음이라 자동으로 위에 그려진다. */}
      <div
        ref={fgRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={(e) => {
          // 열린 상태에서 콘텐츠 클릭 → 닫기 + 클릭 무효화 (네비게이션 방지)
          if (open) {
            e.preventDefault();
            e.stopPropagation();
            snapTo(0);
          }
        }}
        className="relative"
        // pan-y: 브라우저는 세로만 처리, 가로는 JS 가 받음.
        // willChange 는 인터랙션 중에만 — 상시면 iOS Safari 가 항상 GPU 레이어로 승격해서
        // sticky 형제 위에 그려버림 (Plan 탭 미니지도 가리는 버그 원인).
        style={{
          touchAction: "pan-y",
          willChange: interacting || open ? "transform" : "auto",
        }}
      >
        {children}
      </div>
    </div>
  );
}
