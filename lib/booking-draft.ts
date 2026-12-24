// 적다 만 새 예약 — 메일 앱에서 예약번호를 보고 오는 사이 아이폰이 앱을 비우면 적던 게 사라졌음.
// 저장하거나 시트를 닫으면 지우므로, 남아 있다는 건 적는 도중에 앱이 꺼졌다는 뜻.
export type BookingDraft = {
  kind: "flight" | "stay" | "transport" | "activity";
  title: string;
  start: string;
  end: string;
  location: string;
  code: string;
  notes: string;
};

const KEEP_MS = 24 * 3600_000;
const keyOf = (tripId: number) => `gotrip:booking-draft:${tripId}`;

export const hasWords = (d: BookingDraft) => [d.title, d.location, d.code, d.notes].some((v) => v.trim() !== "");

/** 저장된 글을 읽음 — 하루 지났거나 모양이 다르면 null */
export function parseDraft(raw: string | null, now: number): BookingDraft | null {
  try {
    const { at, d } = JSON.parse(raw ?? "null") as { at: number; d: BookingDraft };
    const ok = now - at < KEEP_MS && ["flight", "stay", "transport", "activity"].includes(d.kind);
    return ok && [d.title, d.start, d.end, d.location, d.code, d.notes].every((v) => typeof v === "string") && hasWords(d) ? d : null;
  } catch {
    return null;
  }
}

export function readBookingDraft(tripId: number): BookingDraft | null {
  try {
    return parseDraft(localStorage.getItem(keyOf(tripId)), Date.now());
  } catch {
    return null; // 저장소가 막힌 브라우저
  }
}

export function keepBookingDraft(tripId: number, d: BookingDraft | null) {
  try {
    if (d && hasWords(d)) localStorage.setItem(keyOf(tripId), JSON.stringify({ at: Date.now(), d }));
    else localStorage.removeItem(keyOf(tripId));
  } catch {
    /* 저장소가 막힌 브라우저 — 전처럼 남지 않을 뿐 */
  }
}
