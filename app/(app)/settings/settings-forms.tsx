"use client";

import { useActionState, useState, useTransition } from "react";
import { Button, Input, Label, useConfirm } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { logoutAction } from "../actions";
import { changePasswordAction, logoutOtherDevicesAction, type PasswordState } from "./actions";

const initial: PasswordState = { error: null };

export function SettingsForms({
  email,
  sharedTrips,
}: {
  email: string;
  sharedTrips: { id: number; title: string }[];
}) {
  const { show } = useToast();
  const confirm = useConfirm();
  const [revoking, startRevoke] = useTransition();
  const [shown, setShown] = useState(false);
  // 제어 입력 — React 19 는 액션 후 비제어 폼을 비워서, 오류가 나도 입력이 사라졌음
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const field = (k: keyof typeof pw) => ({
    name: k,
    value: pw[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setPw((p) => ({ ...p, [k]: e.target.value })),
  });
  const [state, formAction, pending] = useActionState(async (prev: PasswordState, fd: FormData) => {
    const result = await changePasswordAction(prev, fd);
    if (result.ok) {
      setPw({ current: "", next: "", confirm: "" });
      show({ variant: "success", title: "비밀번호를 바꿨어", description: "다른 기기는 다시 로그인해야 해" });
    }
    return result;
  }, initial);


  async function revokeOthers() {
    const ok = await confirm({
      title: "다른 기기 모두 로그아웃할까?",
      description: "이 기기만 로그인 상태로 남아. 폰을 잃어버렸을 때 써.",
      confirmLabel: "로그아웃",
      tone: "danger",
    });
    if (!ok) return;
    startRevoke(async () => {
      await logoutOtherDevicesAction();
      show({ variant: "success", title: "다른 기기에서 모두 로그아웃했어" });
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="text-title font-semibold mb-3">비밀번호 변경</h2>
        <form action={formAction} className="flex flex-col gap-3">
          {/* iOS 암호 자동완성: 이메일(숨김) + current/new-password 힌트로 키체인 저장 제안 */}
          <input type="text" name="username" autoComplete="username" value={email} hidden readOnly />
          <div>
            <Label htmlFor="pw-current">지금 비밀번호</Label>
            <Input id="pw-current" {...field("current")} type={shown ? "text" : "password"} autoComplete="current-password" required />
          </div>
          <div>
            <Label htmlFor="pw-next">새 비밀번호 (8자 이상)</Label>
            <Input id="pw-next" {...field("next")} type={shown ? "text" : "password"} autoComplete="new-password" minLength={8} required />
          </div>
          <div>
            <Label htmlFor="pw-confirm">새 비밀번호 확인</Label>
            <Input id="pw-confirm" {...field("confirm")} type={shown ? "text" : "password"} autoComplete="new-password" minLength={8} required />
          </div>
          <label className="flex items-center gap-2 text-caption text-[var(--color-text-3)]">
            <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />
            비밀번호 보기
          </label>
          {state.error && (
            <p role="alert" className="text-caption text-[var(--color-danger)]">
              {state.error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "바꾸는 중…" : "비밀번호 바꾸기"}
          </Button>
          <p className="text-micro text-[var(--color-text-3)]">바꾸면 다른 기기의 로그인은 모두 끊겨.</p>
        </form>
      </section>

      {sharedTrips.length > 0 && <SharedLinks trips={sharedTrips} />}

      <section>
        <h2 className="text-title font-semibold mb-1.5">로그인 관리</h2>
        <p className="text-caption text-[var(--color-text-3)] mb-3">
          폰을 잃어버렸거나 다른 기기에서 로그인한 게 걱정되면.
        </p>
        <div className="flex flex-col gap-2">
          <Button variant="tonal" onClick={revokeOthers} disabled={revoking}>
            {revoking ? "처리 중…" : "다른 기기 모두 로그아웃"}
          </Button>
          <form action={logoutAction}>
            <Button variant="danger" type="submit" full>
              이 기기에서 로그아웃
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}

// 읽기 전용 공유 링크가 켜진 여행 목록 — 끄면 보낸 링크로는 더 이상 못 봄
function SharedLinks({ trips }: { trips: { id: number; title: string }[] }) {
  const [list, setList] = useState(trips);
  const { show } = useToast();
  async function stop(id: number) {
    const res = await fetch(`/api/trips/${id}/share`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      show({ variant: "error", title: "끄지 못했어", description: "연결 상태를 확인해줘" });
      return;
    }
    setList((l) => l.filter((t) => t.id !== id));
    show({ variant: "success", title: "공유 링크를 껐어" });
  }
  if (list.length === 0) return null;
  return (
    <section>
      <h2 className="text-title font-semibold mb-1.5">공유 중인 여행</h2>
      <p className="text-caption text-[var(--color-text-3)] mb-3">링크가 있으면 누구나 일정을 볼 수 있어.</p>
      <ul className="flex flex-col gap-2">
        {list.map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2.5"
          >
            <span className="flex-1 min-w-0 truncate text-body-s">{t.title}</span>
            <button
              type="button"
              onClick={() => stop(t.id)}
              className="pressable tap-target shrink-0 text-caption text-[var(--color-danger)]"
            >
              링크 끄기
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
