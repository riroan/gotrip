"use client";

import { actionErrorMessage, safeAction } from "@/lib/safe-action";
import { ThemePicker } from "@/components/theme-picker";
import { CalendarLink } from "@/components/calendar-link";
import { useActionState, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonClass, Input, Label, useConfirm } from "@/components/ui";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { clearDeviceData, unsentCount } from "@/lib/clear-device-data";
import { useToast } from "@/lib/toast";
import {
  changePasswordAction,
  confirmTotpAction,
  disableTotpAction,
  logoutOtherDevicesAction,
  startTotpSetupAction,
  type PasswordState,
} from "./actions";

const initial: PasswordState = { error: null };

export function SettingsForms({
  email,
  sharedTrips,
  totpEnabled,
  calendarToken,
}: {
  email: string;
  sharedTrips: { id: number; title: string }[];
  totpEnabled: boolean;
  calendarToken: string | null;
}) {
  const { show } = useToast();
  const confirm = useConfirm();
  const [revoking, startRevoke] = useTransition();
  const [leaving, startLeave] = useTransition();
  const client = useQueryClient();
  const [shown, setShown] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  // 제어 입력 — React 19 는 액션 후 비제어 폼을 비워서, 오류가 나도 입력이 사라졌음
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const field = (k: keyof typeof pw) => ({
    name: k,
    value: pw[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setPw((p) => ({ ...p, [k]: e.target.value })),
  });
  const [state, formAction, pending] = useActionState(async (prev: PasswordState, fd: FormData) => {
    const result = await safeAction(prev, () => changePasswordAction(prev, fd));
    if (result.ok) {
      setPw({ current: "", next: "", confirm: "" });
      setPwOpen(false);
      show({ variant: "success", title: "비밀번호를 바꿨어", description: "다른 기기는 다시 로그인해야 해" });
    }
    return result;
  }, initial);


  async function logout() {
    const unsent = unsentCount(client);
    if (unsent > 0) {
      const ok = await confirm({
        title: "아직 못 올린 저장이 있어",
        description: `오프라인에서 저장한 ${unsent}개가 사라져. 인터넷이 될 때 앱을 한 번 열면 올라가.`,
        confirmLabel: "그래도 로그아웃",
        tone: "danger",
      });
      if (!ok) return;
    }
    startLeave(async () => {
      // 로그아웃이 되고 나서 지움 — 오프라인이라 실패했는데 데이터만 사라지지 않게
      const res = await fetch("/api/auth/logout", { method: "POST", redirect: "manual" }).catch(() => null);
      if (!res?.ok) {
        show({ variant: "error", title: "로그아웃하지 못했어", description: "연결 상태를 확인해줘" });
        return;
      }
      await clearDeviceData(client);
      window.location.replace("/login?gate=0");
    });
  }

  async function revokeOthers() {
    const ok = await confirm({
      title: "다른 기기 모두 로그아웃할까?",
      description: "이 기기만 로그인 상태로 남아. 폰을 잃어버렸을 때 써.",
      confirmLabel: "로그아웃",
      tone: "danger",
    });
    if (!ok) return;
    startRevoke(async () => {
      try {
        await logoutOtherDevicesAction();
      } catch {
        show({ variant: "error", title: "로그아웃 실패", description: actionErrorMessage() });
        return;
      }
      show({ variant: "success", title: "다른 기기에서 모두 로그아웃했어" });
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="text-title font-semibold mb-1.5">화면 테마</h2>
        <p className="text-caption text-[var(--color-text-3)] mb-3">
          햇빛 아래(여행 중 야외)에선 라이트가 잘 보여. 자동은 아이폰 설정을 따라가. 이 기기에만 저장.
        </p>
        <ThemePicker />
      </section>

      <section>
        <h2 className="text-title font-semibold mb-1.5">내 데이터</h2>
        <p className="text-caption text-[var(--color-text-3)] mb-3">
          모든 여행(일정·장소·예약·준비물·경비·메모)을 JSON 파일 하나로 받아 둬. 공유 링크는 빠져.
        </p>
        <a href="/api/export" download className={buttonClass({ variant: "tonal", full: true })}>
          백업 파일 받기
        </a>
        <RestoreBackup />
      </section>

      <Shortcuts />

      <section>
        <h2 className="text-title font-semibold mb-1.5">캘린더 구독</h2>
        <CalendarLink initial={calendarToken} />
      </section>

      {sharedTrips.length > 0 && <SharedLinks trips={sharedTrips} />}

      <TwoFactor email={email} enabled={totpEnabled} />

      <section>
        <h2 className="text-title font-semibold">
          {/* 어쩌다 한 번 쓰는 칸 셋이 화면을 다 차지하지 않게 접어 둠 */}
          <button
            type="button"
            onClick={() => setPwOpen((v) => !v)}
            aria-expanded={pwOpen}
            className="pressable -mx-1 px-1 min-h-11 w-full flex items-center justify-between text-left"
          >
            비밀번호 변경
            <ChevronDown aria-hidden className={cn("w-4 h-4 text-[var(--color-text-3)] transition-transform", pwOpen && "rotate-180")} />
          </button>
        </h2>
        {pwOpen && (
        <form action={formAction} className="mt-2 flex flex-col gap-3">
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
        )}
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
          <Button variant="danger" full onClick={logout} disabled={leaving}>
            {leaving ? "로그아웃 중…" : "이 기기에서 로그아웃"}
          </Button>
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

// 2단계 인증 — 비밀번호가 새도 인증 앱 코드 없이는 로그인 못 함.
// 아이폰은 "인증 앱에 추가" 를 누르면 '암호' 앱에 바로 등록 (otpauth:// 링크).
function TwoFactor({ email, enabled: initial }: { email: string; enabled: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [setup, setSetup] = useState<{ secret: string; url: string } | null>(null);
  const [code, setCode] = useState("");
  // 켜기 전에 지금 비밀번호 확인 — null 이면 아직 안 물어봄
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const { show } = useToast();

  const codeInput = (
    <Input
      value={code}
      onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      placeholder="6자리 코드"
      aria-label="인증 코드"
    />
  );

  return (
    <section>
      <h2 className="text-title font-semibold mb-1.5">2단계 인증</h2>
      <p className="text-caption text-[var(--color-text-3)] mb-3">
        {enabled
          ? "켜짐 — 로그인할 때 인증 앱의 6자리 코드도 필요해."
          : "비밀번호가 새도 인증 앱 코드 없이는 로그인 못 하게. 아이폰 '암호' 앱으로도 돼."}
      </p>

      {!enabled && !setup && password === null && (
        <Button variant="tonal" onClick={() => setPassword("")}>
          2단계 인증 켜기
        </Button>
      )}
      {!enabled && !setup && password !== null && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            startBusy(async () => {
              setError(null);
              const r = await startTotpSetupAction(password).catch(() => ({ error: actionErrorMessage() }));
              if (r.error !== null) return setError(r.error);
              setSetup(r as { secret: string; url: string });
              setPassword(null);
            });
          }}
        >
          <input type="text" name="username" autoComplete="username" value={email} hidden readOnly />
          <div>
            <Label htmlFor="totp-password">지금 비밀번호</Label>
            <Input id="totp-password" type="password" autoComplete="current-password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p role="alert" className="text-caption text-[var(--color-danger)]">{error}</p>}
          <Button type="submit" variant="tonal" disabled={busy || !password}>
            {busy ? "확인 중…" : "계속"}
          </Button>
        </form>
      )}

      {!enabled && setup && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3">
          <ol className="text-caption text-[var(--color-text-2)] list-decimal pl-4 space-y-1">
            <li>아래 버튼으로 인증 앱에 추가 (아이폰은 &apos;암호&apos; 앱이 열려)</li>
            <li>앱에 뜬 6자리 코드를 넣고 확인</li>
          </ol>
          <a href={setup.url} className={buttonClass({ variant: "tonal" })}>
            인증 앱에 추가
          </a>
          <details className="text-micro text-[var(--color-text-3)]">
            <summary className="cursor-pointer">직접 입력용 키 보기</summary>
            <code className="mt-1 block break-all font-mono text-[var(--color-text-2)] select-all">{setup.secret}</code>
          </details>
          {codeInput}
          {error && <p role="alert" className="text-caption text-[var(--color-danger)]">{error}</p>}
          <Button
            disabled={busy || code.replace(/\s/g, "").length !== 6}
            onClick={() =>
              startBusy(async () => {
                const r = await confirmTotpAction(code).catch(() => ({ error: actionErrorMessage() }));
                if (r.error) return setError(r.error);
                setEnabled(true);
                setSetup(null);
                setCode("");
                setError(null);
                show({ variant: "success", title: "2단계 인증을 켰어", description: "다른 기기는 다시 로그인해야 해" });
              })
            }
          >
            확인하고 켜기
          </Button>
        </div>
      )}

      {enabled && (
        <div className="flex flex-col gap-2">
          {codeInput}
          {error && <p role="alert" className="text-caption text-[var(--color-danger)]">{error}</p>}
          <Button
            variant="danger"
            disabled={busy || code.replace(/\s/g, "").length !== 6}
            onClick={() =>
              startBusy(async () => {
                const r = await disableTotpAction(code).catch(() => ({ error: actionErrorMessage() }));
                if (r.error) return setError(r.error);
                setEnabled(false);
                setCode("");
                setError(null);
                show({ variant: "success", title: "2단계 인증을 껐어" });
              })
            }
          >
            지금 코드로 2단계 인증 끄기
          </Button>
        </div>
      )}
    </section>
  );
}

// 백업 파일에서 되살리기 — 항상 새 여행으로 추가 (지금 있는 여행은 그대로). 실수로 지운 여행·서버 이전용.
function RestoreBackup() {
  const { show } = useToast();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function onFile(file: File) {
    setBusy(true);
    try {
      const res = await fetch("/api/import", { method: "POST", headers: { "content-type": "application/json" }, body: await file.text() });
      const data = (await res.json().catch(() => null)) as { restored?: number; error?: string } | null;
      if (!res.ok) {
        const why =
          data?.error === "not_backup" || data?.error === "not_json"
            ? "gotrip 백업 파일이 아니거나 내용이 깨졌어"
            : data?.error === "too_large"
              ? "파일이 너무 커 (5MB까지)"
              : data?.error === "rate_limited"
                ? "잠시 뒤에 다시 해줘"
                : actionErrorMessage();
        show({ variant: "error", title: "되살리지 못했어", description: why });
        return;
      }
      show({ variant: "success", title: `여행 ${data?.restored ?? 0}개를 되살렸어`, description: "홈에 새 여행으로 추가됐어" });
      router.refresh();
    } catch {
      show({ variant: "error", title: "되살리지 못했어", description: actionErrorMessage() });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
        }}
      />
      <Button variant="ghost" full className="mt-2" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? "되살리는 중…" : "백업 파일에서 되살리기"}
      </Button>
      <p className="mt-1.5 text-micro text-[var(--color-text-3)]">지금 있는 여행은 그대로 두고 새 여행으로 추가돼.</p>
    </>
  );
}

// 바로가기 주소 — 아이폰 단축어 앱('URL 열기')·위젯·NFC 태그에 넣으면 진행 중 여행의 그 화면이 바로 열림.
// 안드로이드는 홈 화면 아이콘을 길게 누르면 같은 메뉴가 나옴 (manifest shortcuts).
function Shortcuts() {
  const { show } = useToast();
  const items = [
    { label: "경비 기록", path: "/go/record" },
    { label: "오늘 일정", path: "/go/today" },
    { label: "살 것", path: "/go/buy" },
    { label: "장소 담기", path: "/go/spot?text=" },
  ];
  async function copy(path: string) {
    const url = `${location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      show({ variant: "success", title: "주소를 복사했어", description: url });
    } catch {
      show({ variant: "error", title: "복사 실패", description: url });
    }
  }
  return (
    <section>
      <h2 className="text-title font-semibold mb-1.5">바로가기</h2>
      <p className="text-caption text-[var(--color-text-3)] mb-3">
        아이폰 단축어 앱의 &lsquo;URL 열기&rsquo;에 넣으면 진행 중인 여행의 그 화면이 바로 열려. 안드로이드는 홈 화면 아이콘을 길게 눌러.
      </p>
      <ul className="flex flex-col gap-1.5">
        {items.map((it) => (
          <li key={it.path} className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-line)] px-3 min-h-11">
            <span className="flex-1 min-w-0 text-body-s">
              {it.label} <span className="font-mono text-micro text-[var(--color-text-3)]">{it.path}</span>
            </span>
            <button type="button" onClick={() => void copy(it.path)} className="pressable tap-target tap-text text-caption text-[var(--color-cyan)]">
              주소 복사
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-micro text-[var(--color-text-3)] break-words">
        경비 기록은 뒤에 금액·메모를 붙이면 채워진 채로 열려 — <span className="font-mono">/go/record?amount=540&amp;memo=로손</span> (현금은 <span className="font-mono">&amp;cash=1</span>)
      </p>
      <details className="group mt-2">
        <summary className="pressable min-h-11 flex items-center gap-1.5 list-none [&::-webkit-details-marker]:hidden cursor-pointer text-caption font-semibold text-[var(--color-text-2)]">
          <ChevronDown aria-hidden className="w-4 h-4 shrink-0 -rotate-90 transition-transform group-open:rotate-0 text-[var(--color-text-3)]" />
          지도 앱에서 공유해 바로 담기
        </summary>
        <ol className="pl-5 list-decimal flex flex-col gap-1 text-caption text-[var(--color-text-2)]">
          <li>단축어 앱에서 새 단축어를 만들고, 정보(ⓘ)에서 &lsquo;공유 시트에서 보기&rsquo;를 켜</li>
          <li>&lsquo;URL 인코딩&rsquo; 동작을 넣어 — 대상은 &lsquo;단축어 입력&rsquo;</li>
          <li>&lsquo;URL 열기&rsquo; 동작에 위의 장소 담기 주소를 붙이고, 바로 뒤에 &lsquo;URL 인코딩된 텍스트&rsquo;</li>
          <li>이제 구글 지도·Apple 지도에서 공유 → 이 단축어를 고르면 담는 창이 떠. 타베로그·블로그 글도 이름으로 위치를 찾아 담을 수 있어</li>
        </ol>
        <p className="mt-1.5 text-micro text-[var(--color-text-3)]">
          아이폰은 사파리에서 열리니 처음 한 번은 로그인해. 안드로이드는 홈 화면에 추가해 두면 공유 목록에 gotrip 이 나와.
        </p>
      </details>
    </section>
  );
}
