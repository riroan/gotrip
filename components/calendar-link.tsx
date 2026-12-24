"use client";

// 캘린더 구독 켜기·주소·끄기 — 설정 화면과 예약 탭 시트가 같이 씀.
import { useEffect, useState, useSyncExternalStore } from "react";
import { CalendarPlus, CalendarSync, Copy } from "lucide-react";
import { Button, buttonClass, useConfirm } from "@/components/ui";
import { useToast } from "@/lib/toast";

const noop = () => () => {};

/** initial 을 안 주면(시트) 열릴 때 지금 상태를 물어봄 */
export function CalendarLink({ initial }: { initial?: string | null }) {
  // undefined = 아직 모름
  const [token, setToken] = useState<string | null | undefined>(initial);
  const [busy, setBusy] = useState(false);
  const { show } = useToast();
  const confirm = useConfirm();
  // 서버 렌더에선 주소를 모름
  const host = useSyncExternalStore(noop, () => location.host, () => "");

  useEffect(() => {
    if (initial !== undefined) return;
    let alive = true;
    fetch("/api/calendar-feed")
      .then((r) => (r.ok ? (r.json() as Promise<{ token: string | null }>) : Promise.reject(new Error())))
      .then((d) => alive && setToken(d.token))
      // 못 물어봤으면 꺼진 것처럼 — 켜기는 이미 있는 주소를 그대로 돌려줌
      .catch(() => alive && setToken(null));
    return () => {
      alive = false;
    };
  }, [initial]);

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/calendar-feed", { method: "POST" });
      if (!res.ok) throw new Error();
      setToken(((await res.json()) as { token: string }).token);
    } catch {
      show({ variant: "error", title: "구독 주소를 만들지 못했어", description: "연결 상태를 확인해줘" });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    const ok = await confirm({
      title: "캘린더 구독을 끌까?",
      description: "지금 주소로는 더 이상 일정을 못 받아. 캘린더 앱에 남은 구독은 거기서 지워야 해.",
      confirmLabel: "끄기",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch("/api/calendar-feed", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      show({ variant: "error", title: "끄지 못했어", description: "연결 상태를 확인해줘" });
      return;
    }
    setToken(null);
    show({ variant: "success", title: "캘린더 구독을 껐어" });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/cal/${token}.ics`);
      show({ variant: "success", title: "구독 주소를 복사했어", description: "구글 캘린더는 PC 에서 '다른 캘린더 → URL 로 추가'" });
    } catch {
      show({ variant: "error", title: "복사 실패" });
    }
  }

  return (
    <div>
      <p className="text-caption text-[var(--color-text-3)] mb-3">
        일정·예약·쓰레기 내놓는 날이 캘린더와 위젯에 보이고, 여기서 바꾸면 따라가. 예약번호·메모·경비는 안 나가.
      </p>
      {!token ? (
        <Button variant="tonal" onClick={turnOn} disabled={busy || token === undefined}>
          <CalendarSync aria-hidden className="w-4 h-4" /> {busy ? "만드는 중…" : "캘린더 구독 켜기"}
        </Button>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <a href={`webcal://${host}/cal/${token}.ics`} className={buttonClass()}>
              <CalendarPlus aria-hidden className="w-4 h-4" /> 캘린더에 추가
            </a>
            <Button variant="tonal" onClick={copy}>
              <Copy aria-hidden className="w-4 h-4" /> 주소 복사
            </Button>
          </div>
          <p className="mt-2.5 text-micro text-[var(--color-text-3)]">
            한 번만 추가하면 앞으로 만드는 여행도 나와. 바로는 아니고 캘린더 앱이 정한 간격으로 새로 받아.
          </p>
          <button type="button" onClick={turnOff} className="pressable tap-target mt-2 text-caption text-[var(--color-danger)]">
            구독 끄기
          </button>
        </>
      )}
    </div>
  );
}
