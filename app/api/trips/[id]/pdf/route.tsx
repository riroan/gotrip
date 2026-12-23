import { renderToStream } from "@react-pdf/renderer";
import { prisma } from "@/lib/db";
import { withUser, idParam, notFound, type IdCtx } from "@/lib/api";
import { TripPDF } from "@/lib/pdf/trip-export";
import { placeLabel } from "@/lib/place-label";

// Node 런타임 강제 — react-pdf 가 node-only API (fs, stream) 사용.
export const runtime = "nodejs";

export const GET = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);

  const trip = await prisma.trip.findFirst({
    where: { id, userId },
    include: {
      days: {
        orderBy: { order: "asc" },
        include: {
          items: {
            orderBy: { order: "asc" },
            include: { place: true },
          },
        },
      },
    },
  });
  if (!trip) throw notFound();

  // PDF 데이터 정규화 — react-pdf 컴포넌트가 받는 shape.
  const pdfData = {
    title: trip.title,
    startDate: trip.startDate.toISOString(),
    endDate: trip.endDate.toISOString(),
    timezone: trip.timezone,
    coverColor: trip.coverColor,
    days: trip.days.map((d) => ({
      order: d.order,
      date: d.date.toISOString(),
      title: d.title,
      notes: d.notes,
      items: d.items.map((it) => ({
        placeName: placeLabel(it.place),
        placeAddress: it.place.address,
        startTime: it.startTime,
        durationMin: it.durationMin,
        rating: it.rating,
        visitedAt: it.visitedAt ? it.visitedAt.toISOString() : null,
        memo: it.memo,
      })),
    })),
  };

  const stream = await renderToStream(<TripPDF trip={pdfData} />);

  // 파일명 — 한글 그대로 두면 일부 브라우저가 깨짐. RFC 5987 인코딩 + ASCII fallback.
  const safeTitle = trip.title.replace(/[^\w가-힣\-_. ]/g, "").trim() || "trip";
  const dateRange = `${trip.startDate.toISOString().slice(0, 10)}_${trip.endDate.toISOString().slice(0, 10)}`;
  const filename = `${safeTitle} ${dateRange}.pdf`;
  const encoded = encodeURIComponent(filename);

  // Web ReadableStream 으로 변환 (Next.js Response body)
  const webStream = new ReadableStream({
    start(controller) {
      stream.on("data", (chunk: Buffer) => controller.enqueue(chunk));
      stream.on("end", () => controller.close());
      stream.on("error", (err: Error) => controller.error(err));
    },
  });

  return new Response(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encoded}`,
      "Cache-Control": "no-store",
    },
  });
});
