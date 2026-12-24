"use client";

// 오류 격리: Google 지도가 반쯤만 로드되거나(키 오류·쿼터·현지 데이터 불안정) 마커 생성 중
// 예외를 던지면 예전엔 여행 화면 전체가 '문제가 생겼어'로 깨졌음 → 지도 칸 안에서만 대체 표시.
import { Component, useSyncExternalStore, type ReactNode } from "react";
import { APILoadingStatus, useApiLoadingStatus } from "@vis.gl/react-google-maps";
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

class MapErrorBoundary extends Component<{ children: ReactNode; /** 지도 없이도 되는 것 안내 */ hint?: string }, { failed: boolean; auth: boolean }> {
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
    if (this.state.auth) return <MapDown text={`지금은 지도를 쓸 수 없어${this.props.hint ? `. ${this.props.hint}` : ""}`} />;
    if (!this.state.failed) return this.props.children;
    return <MapDown text="지도를 불러오지 못했어" onRetry={() => this.setState({ failed: false })} />;
  }
}

// 신호 없이 켠 뒤 아직 연결된 적 없음 (layout.tsx 의 스크립트가 표시하고 연결되면 지움)
const startedOffline = () => "offline" in document.documentElement.dataset;
const onOnline = (f: () => void) => {
  window.addEventListener("online", f);
  return () => window.removeEventListener("online", f);
};

const onLineChange = (f: () => void) => {
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => {
    window.removeEventListener("online", f);
    window.removeEventListener("offline", f);
  };
};

/** 지도 칸 감싸기 (APIProvider 안에서) */
export function MapGuard({ children, hint }: { children: ReactNode; hint?: string }) {
  const status = useApiLoadingStatus();
  const online = useSyncExternalStore(onLineChange, () => navigator.onLine, () => true);
  const offline = useSyncExternalStore(onOnline, startedOffline, () => false);
  // 오프라인(지하철·비행기)에서 열면 구글 스크립트를 못 받아 말없이 빈 칸이었음 — 다시 받으려면 새로고침
  if (status === APILoadingStatus.FAILED)
    return online ? <MapDown text="연결되면 다시 불러올 수 있어" onRetry={() => location.reload()} /> : <MapDown text="인터넷이 없어서 지도를 못 불러왔어" />;
  // 구글 스크립트가 저장돼 있어도 지도 그림은 없어 회색 칸뿐 — 연결되면 그때 그림
  if (offline) return <MapDown text="인터넷이 없어서 지도는 연결되면 보여 줄게" />;
  return <MapErrorBoundary hint={hint}>{children}</MapErrorBoundary>;
}

/** 지도 대신 한 줄 — data-map-down 을 보고 감싼 쪽이 칸을 한 줄 높이로 줄임 (빈 칸이 화면 1/4 을 차지하던 것) */
function MapDown({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div
      role="status"
      data-map-down
      className="w-full h-full bg-[var(--color-surface)] flex items-center justify-center gap-2 px-4 text-micro text-[var(--color-text-3)] border-b border-[var(--color-line)]"
    >
      <MapPinOff aria-hidden className="shrink-0 w-4 h-4" />
      <span className="text-balance">{text}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="pressable tap-target shrink-0 h-7 px-2.5 rounded-full border border-[var(--color-line-2)] text-[var(--color-text-2)]">
          다시 시도
        </button>
      )}
    </div>
  );
}
