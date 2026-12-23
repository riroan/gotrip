// 시기 팁 — 줄이 여럿이면 줄마다, '꽃가루: …' 의 이름은 굵게
export function SeasonLines({ text }: { text: string }) {
  const lines = text.split("\n");
  if (lines.length === 1) return <span className="block">{text}</span>;
  return (
    <span className="mt-1 flex flex-col gap-1">
      {lines.map((l) => {
        const m = /^([^:]{1,6}): (.+)$/.exec(l);
        return m ? (
          <span key={l} className="flex gap-2">
            <b className="shrink-0 w-11 font-semibold text-[var(--color-text)]">{m[1]}</b>
            <span className="min-w-0">{m[2]}</span>
          </span>
        ) : (
          <span key={l}>{l}</span>
        );
      })}
    </span>
  );
}
