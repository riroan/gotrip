"use client";

// 트래블월렛 이용내역(엑셀)을 올리면 여행 기간의 카드 결제가 경비로 — 매번 손으로 적지 않게.
// 파일·비밀번호는 기기 안에서만 씀 (서버엔 결제 목록만 감). 이미 있는 경비(같은 날·금액)는 건너뛰어 여러 번 올려도 됨.
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { tripKey, type TripDetail } from "@/lib/hooks/use-trip-data";
import { apiJson, newOnceKey } from "@/lib/hooks/trip-data/core";
import { readXlsx, isEncrypted, XlsxError } from "@/lib/xlsx";
import { parseTravelWallet, pickNew, type ImportedExpense } from "@/lib/travelwallet";
import { formatMoney, totalsByCurrency } from "@/lib/money";
import { useToast } from "@/lib/toast";
import { haptic } from "@/lib/haptic";

type Step =
  | { k: "idle" }
  | { k: "password"; file: Uint8Array; wrong?: boolean }
  | { k: "busy"; label: string }
  | { k: "preview"; onceKey: string; add: ImportedExpense[]; duplicate: number; outside: number };

export function TravelWalletImport({ trip }: { trip: TripDetail }) {
  const qc = useQueryClient();
  const { show } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ k: "idle" });
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function open(file: Uint8Array, password = "") {
    setStep({ k: "busy", label: "여는 중…" });
    setError(null);
    try {
      const items = parseTravelWallet(await readXlsx(file, password));
      if (!items) throw new XlsxError("format");
      setStep({ k: "preview", onceKey: newOnceKey(), ...pickNew(items, trip.expenses, { start: trip.startDate, end: trip.endDate }) });
    } catch (e) {
      if (e instanceof XlsxError && e.code === "password") return setStep({ k: "password", file, wrong: true });
      setStep({ k: "idle" });
      setError("트래블월렛 이용내역 엑셀이 아닌 것 같아");
    }
  }

  async function save(preview: Extract<Step, { k: "preview" }>) {
    const { add, onceKey } = preview;
    setError(null);
    setStep({ k: "busy", label: "넣는 중…" });
    try {
      await apiJson("/api/expenses/import", { method: "POST", onceKey, body: { tripId: trip.id, items: add } });
      await qc.invalidateQueries({ queryKey: tripKey(trip.id) });
      haptic();
      show({ variant: "success", title: `카드 결제 ${add.length}건 넣었어`, description: "분류는 가게 이름으로 짐작한 거라 틀리면 눌러서 고쳐" });
      setStep({ k: "idle" });
    } catch {
      // 답만 못 받았을 수도 있음 — 같은 표(onceKey)로 다시 눌러도 두 번 안 들어감
      setStep(preview);
      setError("저장됐는지 모르겠어 — 인터넷 연결 확인하고 다시 눌러 줘 (두 번 들어가진 않아)");
      void qc.invalidateQueries({ queryKey: tripKey(trip.id) });
    }
  }

  const link = "pressable tap-target tap-text self-start text-caption text-[var(--color-cyan)]";
  return (
    <div className="flex flex-col gap-1.5">
      <input
        ref={input}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const bytes = new Uint8Array(await f.arrayBuffer());
          setPw("");
          if (isEncrypted(bytes)) setStep({ k: "password", file: bytes });
          else void open(bytes);
        }}
      />
      {step.k === "idle" && (
        <button type="button" onClick={() => input.current?.click()} className={link}>
          + 트래블월렛 내역 가져오기 <span className="inline-block">(카드 결제 자동 기록)</span>
        </button>
      )}
      {error && <p className="text-micro text-[var(--color-danger)]">{error}</p>}
      {step.k === "busy" && <p className="text-caption text-[var(--color-text-3)]">{step.label}</p>}
      {step.k === "password" && (
        <form
          className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (pw) void open(step.file, pw);
          }}
        >
          <label className="text-caption text-[var(--color-text-2)]" htmlFor="tw-pw">
            엑셀 파일 비밀번호 — 이 기기에서만 쓰고 저장 안 해
          </label>
          <div className="flex gap-2">
            <input
              id="tw-pw"
              type="password"
              autoComplete="off"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              className="flex-1 min-w-0 h-10 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-line)] px-3 text-body-s outline-none focus:border-[var(--color-cyan)]"
            />
            <button type="submit" disabled={!pw} className="pressable tap-target px-3 h-10 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-caption disabled:opacity-40">
              열기
            </button>
            <button type="button" onClick={() => setStep({ k: "idle" })} className="pressable tap-target px-2 text-caption text-[var(--color-text-3)]">
              취소
            </button>
          </div>
          {step.wrong && <p className="text-micro text-[var(--color-danger)]">비밀번호가 맞지 않아</p>}
        </form>
      )}
      {step.k === "preview" && (
        <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3">
          <p className="text-body-s">
            {step.add.length > 0 ? (
              <>
                새 카드 결제 <b className="tabular-nums">{step.add.length}건</b>{" "}
                <span className="tabular-nums">({totalsByCurrency(step.add).map(([c, s]) => formatMoney(s, c)).join(" · ")})</span>
              </>
            ) : (
              "새로 넣을 결제가 없어"
            )}
          </p>
          {(step.duplicate > 0 || step.outside > 0) && (
            <p className="text-micro text-[var(--color-text-3)]">
              {[step.duplicate > 0 && `이미 있는 ${step.duplicate}건`, step.outside > 0 && `여행 기간 밖 ${step.outside}건`].filter(Boolean).join(" · ")} 빼고
            </p>
          )}
          <div className="flex gap-2">
            {step.add.length > 0 && (
              <button type="button" onClick={() => void save(step)} className="pressable tap-target px-3 h-9 rounded-[var(--radius-pill)] bg-[var(--color-cyan)] text-[var(--color-app)] text-caption font-semibold">
                경비에 넣기
              </button>
            )}
            <button type="button" onClick={() => setStep({ k: "idle" })} className="pressable tap-target px-3 h-9 text-caption text-[var(--color-text-3)]">
              {step.add.length > 0 ? "취소" : "닫기"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
