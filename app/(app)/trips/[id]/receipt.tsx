"use client";

// 경비 영수증 — 여행 경비를 종이 영수증처럼 한 장으로. 재미 + 이미지로 저장·공유.
// 테마와 무관하게 늘 흰 종이. 화면과 이미지가 같은 줄 목록(lines)을 그림.
import { useBackClose } from "@/lib/hooks/use-back-close";
import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState } from "react";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { commonCurrency, totalInKrw, type KrwRates } from "@/lib/fx";
import { cashSpent, formatMoney, totalsByCurrency } from "@/lib/money";
import { useTripLocalDate } from "@/lib/hooks/use-trip-local-date";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";

type Expense = TripDetail["expenses"][number];
type Line =
  | { k: "rule" }
  | { k: "text"; text: string; bold?: boolean; center?: boolean; title?: boolean }
  | { k: "row"; left: string; right: string; bold?: boolean; big?: boolean };

// 내역이 이보다 많으면 (한 달 살기) 날짜별 합계로 시작
const LONG = 40;
const PAPER = "#fbfaf5";
const INK = "#1c1c1c";
// 종이 폭·여백·줄 높이 (CSS px) — 화면과 이미지가 같은 값
const W = 340;
const PAD = 20;
const lineH = (l: Line) => (l.k === "rule" ? 17 : (l.k === "row" && l.big) || (l.k === "text" && l.title) ? 24 : 19);
const fontPx = (l: Line) => ((l.k === "row" && l.big) || (l.k === "text" && l.title) ? 15 : 12);

function receiptLines(
  trip: TripDetail,
  catLabel: (c: string | null) => string,
  rates: KrwRates | null,
  people: number,
  detail: boolean,
  today: string,
): Line[] {
  // 여행 중이면 오늘까지만 나눔 — 30일로 나누면 하루 평균이 실제보다 훨씬 적게 나옴
  const ended = today > trip.endDate.slice(0, 10);
  const passed = trip.days.filter((d) => d.date.slice(0, 10) <= today).length;
  const span = ended || passed === 0 ? trip.days.length : passed;
  const out: Line[] = [
    { k: "text", text: "G O T R I P", bold: true, center: true, title: true },
    { k: "text", text: trip.title, bold: true, center: true },
    { k: "text", text: `${formatDayMarker(trip.startDate)} – ${formatDayMarker(trip.endDate)} · ${trip.days.length}일`, center: true },
    { k: "rule" },
  ];
  const sorted = [...trip.expenses].sort((a, b) => a.spentOn.localeCompare(b.spentOn) || a.id - b.id);
  const byDate = new Map<string, Expense[]>();
  for (const e of sorted) {
    const d = e.spentOn.slice(0, 10);
    byDate.set(d, [...(byDate.get(d) ?? []), e]);
  }
  if (sorted.length === 0) out.push({ k: "text", text: "아직 기록이 없어", center: true });
  const name = (e: Expense) => e.memo?.trim() || catLabel(e.category);
  for (const [date, list] of byDate) {
    const day = `${date < trip.startDate.slice(0, 10) ? "출발 전 " : ""}${formatDayMarker(`${date}T00:00:00Z`)}`;
    if (detail) {
      out.push({ k: "text", text: day, bold: true });
      for (const e of list) out.push({ k: "row", left: `${name(e)}${e.cash ? " [현금]" : ""}`, right: formatMoney(e.amount, e.currency) });
    } else {
      const sum = totalsByCurrency(list).map(([c, v]) => formatMoney(v, c)).join(" + ");
      out.push({ k: "row", left: `${day} · ${list.length}건`, right: sum });
    }
  }
  const totals = totalsByCurrency(trip.expenses);
  const main = totals[0]?.[0];
  if (main) {
    // 순서·가장 큰 지출은 환율로 견줘 보고, 금액은 낸 통화 그대로
    const { value } = commonCurrency(totals, rates);
    const worth = (e: Expense) => value(e.amount, e.currency);
    const krwTotal = rates ? totalInKrw(totals, rates) : null;
    const byCat = new Map<string, Expense[]>();
    for (const e of trip.expenses) byCat.set(catLabel(e.category), [...(byCat.get(catLabel(e.category)) ?? []), e]);
    const sumOf = (list: Expense[]) => list.reduce((a, e) => a + worth(e), 0);
    out.push({ k: "rule" });
    for (const [label, list] of [...byCat].sort((a, b) => sumOf(b[1]) - sumOf(a[1])))
      out.push({ k: "row", left: label, right: totalsByCurrency(list).map(([c, v]) => formatMoney(v, c)).join(" + ") });
    out.push({ k: "rule" });
    totals.forEach(([c, v], i) => out.push({ k: "row", left: i === 0 ? "합계" : "", right: formatMoney(v, c), bold: true, big: true }));
    if (krwTotal != null && (totals.length > 1 || main !== "KRW")) out.push({ k: "row", left: "원화로 약", right: formatMoney(krwTotal, "KRW") });
    const cash = cashSpent(trip.expenses, main);
    if (cash > 0) {
      out.push({ k: "row", left: "현금", right: formatMoney(cash, main) });
      out.push({ k: "row", left: "카드", right: formatMoney(totals[0][1] - cash, main) });
    }
    out.push({ k: "row", left: "하루 평균", right: formatMoney(Math.round(totals[0][1] / span), main) });
    if (people > 1) out.push({ k: "row", left: `1인당 (${people}명)`, right: totals.map(([c, v]) => formatMoney(Math.round(v / people), c)).join(" + ") });
    const biggest = trip.expenses.reduce<Expense | null>((m, e) => (!m || worth(e) > worth(m) ? e : m), null);
    if (biggest) out.push({ k: "row", left: `가장 큰 지출 · ${name(biggest)}`, right: formatMoney(biggest.amount, biggest.currency) });
  }
  out.push({ k: "rule" });
  out.push({ k: "text", text: `총 ${trip.expenses.length}건 · ${byDate.size}일 기록`, center: true });
  out.push({ k: "text", text: ended ? "잘 다녀왔어. 또 가자!" : "여기까지. 남은 여행도 잘 놀자!", center: true });
  return out;
}

const serial = (trip: TripDetail) => `${String(trip.id).padStart(4, "0")} ${trip.startDate.slice(0, 10).replaceAll("-", "")}`;
// 바코드 흉내 — [검정 폭, 흰 폭] 반복 (13px 주기)
const BARS: Array<[number, number]> = [[2, 3], [1, 2], [3, 2]];

// 같은 줄 목록을 캔버스에 — 외부 라이브러리 없이 (DOM 캡처는 iOS 에서 글꼴·보안 제약이 많음)
function drawReceipt(lines: Line[], serialText: string, fontFamily: string): HTMLCanvasElement {
  const TOP = 28;
  const body = lines.reduce((a, l) => a + lineH(l), 0);
  const H = TOP + body + 12 + 36 + 22 + TOP;
  const scale = 3;
  const cv = document.createElement("canvas");
  cv.width = W * scale;
  cv.height = H * scale;
  const g = cv.getContext("2d")!;
  g.scale(scale, scale);
  // 종이 + 위아래 톱니 (6px 깊이, 12px 주기)
  g.fillStyle = PAPER;
  g.beginPath();
  g.moveTo(0, 6);
  for (let x = 0; x < W; x += 12) {
    g.lineTo(x + 6, 0);
    g.lineTo(x + 12, 6);
  }
  g.lineTo(W, H - 6);
  for (let x = W; x > 0; x -= 12) {
    g.lineTo(x - 6, H);
    g.lineTo(x - 12, H - 6);
  }
  g.closePath();
  g.fill();
  g.fillStyle = INK;
  g.textBaseline = "middle";
  const fit = (text: string, max: number) => {
    if (g.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  };
  let y = TOP;
  for (const l of lines) {
    const h = lineH(l);
    const mid = y + h / 2;
    if (l.k === "rule") {
      g.save();
      g.strokeStyle = "rgba(0,0,0,0.4)";
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(PAD, mid);
      g.lineTo(W - PAD, mid);
      g.stroke();
      g.restore();
    } else {
      g.font = `${l.bold ? "bold " : ""}${fontPx(l)}px ${fontFamily}`;
      if (l.k === "text") {
        g.textAlign = l.center ? "center" : "left";
        g.fillText(fit(l.text, W - PAD * 2), l.center ? W / 2 : PAD, mid);
      } else {
        g.textAlign = "right";
        g.fillText(l.right, W - PAD, mid);
        g.textAlign = "left";
        g.fillText(fit(l.left, W - PAD * 2 - g.measureText(l.right).width - 12), PAD, mid);
      }
    }
    y += h;
  }
  y += 12;
  const bw = (W - PAD * 2) * 0.8;
  let x = (W - bw) / 2;
  for (let i = 0; x < (W + bw) / 2; i++) {
    const [on, off] = BARS[i % BARS.length];
    g.fillRect(x, y, on, 36);
    x += on + off;
  }
  g.font = `10px ${fontFamily}`;
  g.textAlign = "center";
  g.fillText(serialText.split("").join(" "), W / 2, y + 36 + 11);
  return cv;
}

export function ReceiptDialog({
  open,
  onOpenChange,
  trip,
  catLabel,
  rates,
  people,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  trip: TripDetail;
  catLabel: (category: string | null) => string;
  /** 환율이 있으면 원화 환산 합계 */
  rates: KrwRates | null;
  people: number;
}) {
  const [detail, setDetail] = useState(trip.expenses.length <= LONG);
  const today = useTripLocalDate(trip.timezone);
  const paper = useRef<HTMLDivElement>(null);
  const lines = receiptLines(trip, catLabel, rates, people, detail, today);

  async function saveImage() {
    const family = paper.current ? getComputedStyle(paper.current).fontFamily : "monospace";
    const cv = drawReceipt(lines, serial(trip), family);
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png"));
    if (!blob) return;
    const file = new File([blob], `${trip.title} 영수증.png`, { type: "image/png" });
    // iPhone 은 공유 시트(사진에 저장·카톡), 그 외는 다운로드 — CSV 내보내기와 같은 방식
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `${trip.title} 영수증` });
      } catch {
        /* 공유 시트 닫음 */
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  useBackClose(open, () => onOpenChange(false));

  const btn = "pressable tap-target h-9 px-3.5 rounded-full bg-white/15 text-white text-caption font-semibold whitespace-nowrap";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/70" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[61] overflow-y-auto px-5 py-[max(env(safe-area-inset-top),24px)] flex flex-col items-center gap-3"
          onClick={(e) => e.target === e.currentTarget && onOpenChange(false)}
        >
          <Dialog.Title className="sr-only">{trip.title} 영수증</Dialog.Title>
          <div className="flex flex-wrap justify-center gap-2">
            {trip.expenses.length > 0 && (
              <>
                <button type="button" onClick={() => setDetail((v) => !v)} className={btn}>
                  {detail ? "날짜별 합계로" : "전체 내역으로"}
                </button>
                <button type="button" onClick={saveImage} className={btn}>
                  이미지로 저장
                </button>
              </>
            )}
            <Dialog.Close className={btn}>닫기</Dialog.Close>
          </div>

          {/* 종이 — 위아래 톱니 */}
          <div
            ref={paper}
            className="w-full shrink-0 font-mono py-7"
            style={{
              maxWidth: W,
              paddingInline: PAD,
              background: PAPER,
              color: INK,
              mask: "conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom/12px 51% repeat-x, conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top/12px 51% repeat-x",
            }}
          >
            {lines.map((l, i) =>
              l.k === "rule" ? (
                <div key={i} aria-hidden className="flex items-center" style={{ height: lineH(l) }}>
                  <div className="w-full border-t border-dashed border-black/40" />
                </div>
              ) : l.k === "text" ? (
                <div
                  key={i}
                  className={cn("truncate tabular-nums", l.bold && "font-bold", l.center && "text-center")}
                  style={{ height: lineH(l), lineHeight: `${lineH(l)}px`, fontSize: fontPx(l) }}
                >
                  {l.text}
                </div>
              ) : (
                <div
                  key={i}
                  className={cn("flex justify-between gap-3", l.bold && "font-bold")}
                  style={{ height: lineH(l), lineHeight: `${lineH(l)}px`, fontSize: fontPx(l) }}
                >
                  <span className="min-w-0 truncate">{l.left}</span>
                  <span className="shrink-0 tabular-nums">{l.right}</span>
                </div>
              ),
            )}
            {/* 바코드 흉내 */}
            <div
              aria-hidden
              className="mt-3 mx-auto h-9 w-4/5"
              style={{
                background: `repeating-linear-gradient(90deg, ${INK} 0 2px, #0000 2px 5px, ${INK} 5px 6px, #0000 6px 8px, ${INK} 8px 11px, #0000 11px 13px)`,
              }}
            />
            <div className="text-center text-[10px] tracking-[0.25em] mt-1 tabular-nums">{serial(trip)}</div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
