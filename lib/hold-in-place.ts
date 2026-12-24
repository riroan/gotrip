// 누른 것이 손가락 밑에 그대로 있게 — 위쪽 카드가 바뀌어(다음 일정이 넘어감·카드가 사라짐) 목록이 밀리면 그만큼 스크롤을 맞춤.
// 브라우저의 스크롤 앵커링은 Safari 에 없음. 다시 그려진 뒤 화면에 나가기 전(rAF)에 맞춰서 튀는 게 안 보임.
export function holdInPlace(el: Element, ms = 700) {
  const top = el.getBoundingClientRect().top;
  const end = performance.now() + ms;
  let on = true;
  const stop = () => {
    on = false;
    for (const t of ["touchmove", "wheel", "keydown"]) window.removeEventListener(t, stop);
  };
  // 그 사이 직접 스크롤하면 손을 뗌
  for (const t of ["touchmove", "wheel", "keydown"]) window.addEventListener(t, stop, { passive: true });
  const step = () => {
    if (!on) return;
    if (!el.isConnected || performance.now() > end) return stop();
    const by = el.getBoundingClientRect().top - top;
    if (Math.abs(by) >= 1) window.scrollBy({ top: by, behavior: "instant" });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
