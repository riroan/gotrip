// 짧은 햅틱 피드백.
// - Android 등: navigator.vibrate
// - iOS: vibrate 미지원. iOS 18+ Safari(홈 화면 앱 포함)는 <input type="checkbox" switch> 가
//   토글될 때 시스템 햅틱을 냄 → 숨긴 switch 를 label 클릭으로 토글하는 알려진 우회법.
//   사용자 탭 이벤트 처리 중(같은 call stack)에 불러야 동작. 지원 안 되는 환경에선 아무 일 없음.
// ※ 실기기 확인 필요 — 비공식 동작이라 iOS 업데이트로 바뀔 수 있음.
export function haptic() {
  if (typeof window === "undefined") return;
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(10);
    return;
  }
  try {
    const label = document.createElement("label");
    label.setAttribute("aria-hidden", "true");
    label.style.position = "fixed";
    label.style.opacity = "0";
    label.style.pointerEvents = "none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    label.click();
    label.remove();
  } catch {
    /* noop */
  }
}
