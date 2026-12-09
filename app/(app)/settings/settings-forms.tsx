"use client";

import { useActionState, useState, useTransition } from "react";
import { Button, Input, Label, useConfirm } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { logoutAction } from "../actions";
import { changePasswordAction, logoutOtherDevicesAction, type PasswordState } from "./actions";

const initial: PasswordState = { error: null };

export function SettingsForms({ email }: { email: string }) {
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
