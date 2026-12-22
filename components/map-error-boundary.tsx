"use client";

// 오류 격리: Google 지도가 반쯤만 로드되거나(키 오류·쿼터·현지 데이터 불안정) 마커 생성 중
// 예외를 던지면 예전엔 여행 화면 전체가 '문제가 생겼어'로 깨졌음 → 지도 칸 안에서만 대체 표시.
import { Component, type ReactNode } from "react";
import { MapPinOff } from "lucide-react";

// 키 인증 실패(도메인 제한·결제 문제)면 구글이 지도 칸에 영어/일반 오류 화면("죄송합니다…")을 그림.
// 구글이 부르는 전역 gm_authFailure 로 알아채서 우리 안내로 바꿈. 다시 시도해도 안 되는 종류라 버튼 없음.
let authFailed = false;
const authListeners = new Set<() => void>();
if (typeof window !== "undefined") {
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    authFailed = true;
    authListeners.forEach((f) => f());
  };
}

export class MapErrorBoundary extends Component<{ children: ReactNode; /** 지도 없이도 되는 것 안내 */ hint?: string }, { failed: boolean; auth: boolean }> {
  state = { failed: false, auth: authFailed };
  private onAuth = () => this.setState({ auth: true });
  componentDidMount() {
    authListeners.add(this.onAuth);
  }
  componentWillUnmount() {
    authListeners.delete(this.onAuth);
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("[map] 지도를 그리다 오류 — 지도 칸만 대체", error);
  }
  render() {
    if (this.state.auth) {
      return (
        <div
          role="status"
          className="w-full h-full min-h-24 bg-[var(--color-surface)] flex flex-col items-center justify-center gap-2 px-6 text-center text-caption text-[var(--color-text-3)]"
        >
          <MapPinOff aria-hidden className="w-5 h-5" />
          <span className="text-balance">지금은 지도를 쓸 수 없어{this.props.hint && `. ${this.props.hint}`}</span>
        </div>
      );
    }
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="status"
        className="w-full h-full min-h-24 bg-[var(--color-surface)] flex flex-col items-center justify-center gap-2 text-caption text-[var(--color-text-3)]"
      >
        <MapPinOff aria-hidden className="w-5 h-5" />
        지도를 불러오지 못했어
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="pressable tap-target h-8 px-3 rounded-full border border-[var(--color-line-2)] text-[var(--color-text-2)]"
        >
          다시 시도
        </button>
      </div>
    );
  }
}
