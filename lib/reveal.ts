// 찾기·바로가기로 고른 항목으로 스크롤 + 잠깐 테두리 강조 — 긴 목록에서 어디인지 바로 보이게.
export function revealElement(el: Element, flash: Element = el, block: ScrollLogicalPosition = "center") {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block, behavior: reduce ? "auto" : "smooth" });
  flash.animate([{ boxShadow: "0 0 0 3px var(--color-cyan)" }, { boxShadow: "0 0 0 3px transparent" }], {
    duration: 1800,
    easing: "ease-out",
  });
}

/** 탭을 막 바꿔 아직 안 그려진 항목 — 나타날 때까지(최대 약 3초) 기다렸다가 */
export function revealWhenReady(selector: string, block?: ScrollLogicalPosition): () => void {
  let tries = 0;
  let timer = 0;
  const look = () => {
    const el = document.querySelector(selector);
    if (el) revealElement(el, el, block);
    else if (tries++ < 40) timer = window.setTimeout(look, 75);
  };
  timer = window.setTimeout(look, 60);
  return () => window.clearTimeout(timer);
}

/** 목록 중간에서 펼쳐지는 입력 폼의 ref — 폼 위쪽을 화면 맨 위로 (여백은 scroll-mt). 키보드가 올라와도 저장 버튼까지 보이게 */
export function formToTop(el: HTMLElement | null) {
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
}
