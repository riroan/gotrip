// 누른 것이 손가락 밑에 그대로 있게 — 위쪽이 바뀌어(다음 일정이 넘어감·경고 줄이 생김) 밀리면 그만큼 스크롤을 맞춤.
// 브라우저의 스크롤 앵커링은 Safari 에 없음. 다시 그려진 뒤 화면에 나가기 전(rAF)에 맞춰서 튀는 게 안 보임.
const STOP = ["touchmove", "wheel", "keydown"];
let held: { el: Element; top: number; end: number } | null = null;
// 그 사이 직접 스크롤하면 손을 뗌
const release = () => {
  held = null;
  for (const t of STOP) window.removeEventListener(t, release);
};

export function holdInPlace(el: Element, ms = 700) {
  const end = performance.now() + ms;
  // 한글은 글자 하나에 입력이 두 번(지우고 넣기) — 이미 붙잡은 것이면 처음 자리 그대로. 둘이 따로 돌면 서로 되돌렸음
  if (held?.el === el) {
    held.end = end;
    return;
  }
  release();
  const h = (held = { el, top: el.getBoundingClientRect().top, end });
  const box = scrollerOf(el);
  for (const t of STOP) window.addEventListener(t, release, { passive: true });
  const step = () => {
    if (held !== h) return;
    if (!el.isConnected || performance.now() > h.end) return release();
    const by = el.getBoundingClientRect().top - h.top;
    if (Math.abs(by) >= 1) box.scrollBy({ top: by, behavior: "instant" });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 시트 안이면 시트의 스크롤, 아니면 화면
function scrollerOf(el: Element): Element | Window {
  for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
  }
  return window;
}

/** 목록이 짧아져도 시트가 줄지 않게 — 아래에 붙은 시트는 줄면 방금 누른 탭이 아래로 달아남. 바꾸기 직전에 부름 */
export function keepHeight(el: HTMLElement | null) {
  if (!el) return;
  const box = scrollerOf(el);
  const room = box instanceof Element ? box.clientHeight - 24 : window.innerHeight;
  el.style.minHeight = `${Math.min(el.offsetHeight, room)}px`;
}
