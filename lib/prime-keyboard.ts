// iOS Safari 는 사용자 탭 이벤트 안에서 focus() 해야만 키보드를 띄움. 시트 검색 input 은
// 탭 시점엔 아직 없으므로, 탭 핸들러에서 이걸 먼저 호출 → 임시 input 에 focus 해 키보드를
// 열어두고, 시트가 열린 뒤 검색 input 으로 focus 가 넘어가면 키보드가 그대로 유지됨.
export function primeKeyboard() {
  const el = document.createElement("input");
  el.setAttribute("aria-hidden", "true");
  el.tabIndex = -1;
  // 16px — iOS 자동 줌 방지. 상단 고정이어야 iOS 가 스크롤 점프 안 함.
  el.style.cssText =
    "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;";
  document.body.appendChild(el);
  el.focus();
  setTimeout(() => el.remove(), 1000);
}
