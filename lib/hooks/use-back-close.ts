"use client";

// 뒤로 가기(아이폰 왼쪽 끝 밀기·안드로이드 뒤로)로 맨 위 창부터 닫기.
// 전엔 시트·전체 지도가 열린 채 뒤로 가면 창이 아니라 여행 화면에서 나가 버렸음.
//
// 창이 하나라도 열리면 같은 주소의 방문 기록을 하나만 얹어 둠. 그 기록이 빠지면(뒤로) 맨 위 창을 닫고,
// 아직 열린 창이 있으면 다시 얹음. ✕ 로 닫으면 얹은 걸 우리가 되돌림 — 홈으로 가는 데 두 번 누르지 않게.
import { useEffect, useRef } from "react";

type Entry = { close: () => void };
const stack: Entry[] = [];
let guardPath: string | null = null; // 얹어 둔 주소 (null = 안 얹음)
let leaving = false; // 우리가 부른 history.back() 을 기다리는 중
let lastUrl = ""; // 얹은 동안 바뀐 주소(?tab=) — 돌아온 뒤 옮겨 적음
let listening = false;
let timer = 0;
let leftover = false; // 앞서 열었던 화면이 얹어 둔 기록을 물려받음

const FLAG = "gtOverlay";
const flagged = (s: unknown) => !!(s as Record<string, unknown> | null)?.[FLAG];

function push() {
  if (guardPath !== null || leaving || stack.length === 0) return;
  // 돌아올 때 브라우저가 옛 스크롤 자리로 끌고 가지 않게 (찾기에서 고른 곳으로 이미 내려가 있음)
  history.scrollRestoration = "manual";
  history.pushState({ ...history.state, [FLAG]: true }, "", window.location.href);
  guardPath = window.location.pathname;
  lastUrl = window.location.href;
}

function sync() {
  timer = 0;
  if (stack.length > 0) return push();
  if (guardPath === null || leaving) return;
  // 창 안의 링크로 다른 화면에 갔으면 그대로 둠
  if (guardPath !== window.location.pathname) {
    guardPath = null;
    history.scrollRestoration = "auto"; // 새 화면이 물려받음 — 그 화면은 브라우저가 자리를 기억하게
    return;
  }
  leaving = true;
  lastUrl = window.location.href;
  history.back();
  // 돌아왔다는 신호가 안 와도 다음 창은 되게
  window.setTimeout(() => (leaving = false), 1500);
}
function schedule(ms: number) {
  window.clearTimeout(timer);
  timer = window.setTimeout(sync, ms);
}

// 사파리는 popstate 를 부른 *다음에* 이 값을 보고 옛 자리로 되돌림 — 바로 auto 로 바꾸면 찾기에서 고른 날로 갔다가 도로 튀어 돌아왔음
function restoreAuto() {
  window.setTimeout(() => {
    if (guardPath === null) history.scrollRestoration = "auto";
  }, 150);
}

function onPop(e: PopStateEvent) {
  if (guardPath !== null && guardPath === window.location.pathname && !flagged(e.state)) {
    // Next 라우터가 볼 일이 아님 — 같은 화면, 같은 주소
    e.stopImmediatePropagation();
    guardPath = null;
    restoreAuto();
    if (window.location.href !== lastUrl) history.replaceState(null, "", lastUrl);
    if (leaving) leaving = false;
    else if (leftover && stack.length === 0) {
      leftover = false;
      history.back(); // 연 창이 없는데 남은 기록만 빠짐 — 하려던 뒤로를 마저
      return;
    } else stack[stack.length - 1]?.close();
    leftover = false;
    // 닫혔는지는 렌더가 끝나야 알 수 있음 (저장할지 묻는 창이 새로 떴을 수도)
    schedule(50);
    return;
  }
  guardPath = null;
  leaving = false;
  history.scrollRestoration = "auto"; // 다른 화면에서 돌아옴 — 이번엔 브라우저가 옛 자리로 데려가야 함
  // 다른 화면에 갔다 오거나 앞으로 가기로, 창 없이 얹은 기록에 닿음 — 하나 더 뒤로
  if (flagged(e.state) && stack.length === 0) {
    e.stopImmediatePropagation();
    history.back();
  }
}

let sheets = 0;

/** open 인 동안 뒤로 가기가 close 를 부름. sheet: 화면 아래를 덮는 창인가 (토스트를 위로 — globals.css) */
export function useBackClose(open: boolean, close: () => void, sheet = true) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (listening) return;
    listening = true;
    // capture — Next 라우터보다 먼저 봄
    window.addEventListener("popstate", onPop, true);
    // 창을 연 채 새로고침됨(아이폰이 뒤에 둔 앱을 비웠다가 다시 열 때도) — 얹은 기록은 남아 있음.
    // 모르고 하나 더 얹으면 다음 뒤로가 헛돌다가 여행 밖으로 나갔음 → 있던 걸 그대로 씀
    if (flagged(history.state) && guardPath === null) {
      guardPath = window.location.pathname;
      lastUrl = window.location.href;
      leftover = true;
    }
  }, []);
  useEffect(() => {
    if (!open) return;
    const entry: Entry = { close: () => latest.current() };
    stack.push(entry);
    schedule(0);
    return () => {
      stack.splice(stack.indexOf(entry), 1);
      // 닫자마자 다른 창을 여는 일이 많음(찾기 → 장소) — 잠깐 두고 봄
      schedule(250);
    };
  }, [open]);
  useEffect(() => {
    if (!open || !sheet) return;
    if (sheets++ === 0) document.body.dataset.sheetOpen = "";
    return () => {
      if (--sheets === 0) delete document.body.dataset.sheetOpen;
    };
  }, [open, sheet]);
}
