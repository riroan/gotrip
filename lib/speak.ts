// 기기 음성으로 읽어 주기 (Web Speech) — 네트워크 없이 됨. 서버 렌더에선 항상 false.
import { useSyncExternalStore } from "react";

const noop = () => () => {};

export function useCanSpeak(): boolean {
  return useSyncExternalStore(noop, () => "speechSynthesis" in window, () => false);
}

export function speak(text: string, lang: string) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}
