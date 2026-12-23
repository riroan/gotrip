import { sumoStep } from "@/lib/festivals";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, notFound, type IdCtx } from "@/lib/api";
import { bookingsToIcs } from "@/lib/ics";
import { serializeBooking } from "@/lib/serialize-trip";
import { paidSteps, prepTimeline, stepDate } from "@/lib/pretrip-timeline";
import { freeCancelDaysLeft } from "@/lib/booking-time";
import { needsReservation, reservationOpens } from "@/lib/weekday-notes";

// GET /api/trips/[id]/calendar — 예약 전체를 .ics 로. iOS Safari/PWA 에서 열면 캘린더 "모두 추가" 시트.
export const GET = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const trip = await prisma.trip.findFirst({
    where: { id, userId },
    select: {
      title: true,
      startDate: true,
      timezone: true,
      days: { orderBy: { order: "asc" }, select: { date: true } },
      checklists: { select: { text: true, done: true } },
      expenses: { select: { memo: true, category: true, spentOn: true } },
      bookings: { orderBy: { startAt: "asc" } },
      places: { select: { id: true, name: true, alias: true, notes: true, dayItems: { select: { day: { select: { date: true } } } } } },
    },
  });
  if (!trip) throw notFound();
  const today = new Date().toISOString().slice(0, 10);
  const icsResponse = (ics: string, name: string) =>
    new NextResponse(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(`${trip.title.replace(/[\\/:*?"<>|]/g, "_")} ${name}.ics`)}`,
        "Cache-Control": "private, no-store",
      },
    });

  // ?prep=1 — 출발 준비 타임라인만 (아직 안 한 것 중 앞으로 할 것)
  if (new URL(req.url).searchParams.has("prep")) {
    const start = trip.startDate.toISOString();
    const steps = prepTimeline(
      trip.timezone,
      trip.days.length,
      Math.round((Date.parse(start.slice(0, 10)) - Date.parse(today)) / 86_400_000),
      [...trip.checklists, ...paidSteps(trip.expenses, start)],
      trip.bookings.map((b) => b.kind),
      [...new Set(trip.days.map((d) => d.date.getUTCMonth() + 1))],
      sumoStep(trip.places, start, trip.days.at(-1)?.date.toISOString() ?? start),
    );
    const list = steps.flatMap(({ step, status }, i) =>
      status === "later" ? [{ id: id * 100 + i, uid: "prep", title: step.text, date: stepDate(start, step), label: "" }] : [],
    );
    return icsResponse(bookingsToIcs(trip.title, [], new Date(), list), "준비");
  }

  // 메모에 '예약 필요' + '예약 오픈: 2/10' 인 곳(아직 예약 전) — 판매 시작일도 캘린더에
  const opens = trip.places.flatMap((p) => {
    if (!needsReservation(p.notes)) return [];
    const visit = p.dayItems.map((it) => it.day.date.toISOString().slice(0, 10)).sort()[0] ?? trip.startDate.toISOString().slice(0, 10);
    const date = reservationOpens(p.notes, visit);
    return date ? [{ id: p.id, title: p.alias ?? p.name, date }] : [];
  });
  // 예약 메모의 '무료 취소 3/10까지' — 마감일도 캘린더에 (지난 마감은 빼고)
  const bookings = trip.bookings.map(serializeBooking);
  const cancels = bookings.flatMap((b) => {
    const c = freeCancelDaysLeft(b, today);
    return c ? [{ id: b.id, title: b.title, date: c.date, label: "무료 취소 마감" }] : [];
  });
  const ics = bookingsToIcs(trip.title, bookings, new Date(), [...opens, ...cancels]);
  return icsResponse(ics, "예약");
});
