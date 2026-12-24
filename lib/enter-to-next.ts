// 칸이 여럿인 창: 자판의 '다음'(Enter) 은 저장이 아니라 다음 칸으로.
// 전엔 예약 이름만 쓰고 누르면 시간도 안 정한 예약이 바로 저장됐음. 마지막 칸이면 자판을 내림.
import type { KeyboardEvent } from "react";

export function enterToNext(e: KeyboardEvent<HTMLFormElement>) {
  const el = e.target;
  // 한글 조합을 끝내는 Enter 는 그대로
  if (e.key !== "Enter" || e.nativeEvent.isComposing || !(el instanceof HTMLInputElement)) return;
  e.preventDefault();
  const fields = [...e.currentTarget.querySelectorAll<HTMLElement>("input, textarea, select")].filter((f) => f.offsetParent && !f.hasAttribute("disabled"));
  const next = fields[fields.indexOf(el) + 1];
  if (next) next.focus();
  else el.blur();
}
