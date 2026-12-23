// 여행 기록 v2 Stage 4 — Trip 회고 PDF.
// design: ~/.gstack/projects/gotrip/riroan-main-design-20260430-174507.md (Stage 4)
//
// 페이지 구조:
//   1. 표지: trip 제목·기간·timezone (Trip.coverColor 배경)
//   2. Day 별: Day 헤더 + 일기 (Day.notes) + 다녀온 장소 카드 (별점·시간·메모)
// 사진은 1차 release scope 밖. 텍스트만으로 회고 가치 유지.
//
// react-pdf 4.x.
// 한글 폰트: NotoSansKR variable (public/fonts/NotoSansKR-Regular.ttf).
// 서버 사이드 렌더 — process.cwd() 기준 경로.

import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";
import path from "node:path";

// 폰트 등록은 module load 시점에 한 번만.
// 서버 (api route) 에서 import 될 때 process.cwd() = repo root.
Font.register({
  family: "NotoSansKR",
  src: path.join(process.cwd(), "public/fonts/NotoSansKR-Regular.ttf"),
});

// 다크 톤 인쇄·스크린 모두 어색해서 PDF 는 light 톤 사용 (인쇄 호환).
const C = {
  bg: "#FFFFFF",
  ink: "#0B1220",
  inkDim: "#4A556A",
  inkMute: "#8A93A6",
  line: "#E2E5EC",
  cyan: "#5EEBDB",
  amber: "#F5B041",
};

const s = StyleSheet.create({
  page: {
    backgroundColor: C.bg,
    color: C.ink,
    fontFamily: "NotoSansKR",
    fontSize: 11,
    paddingTop: 56,
    paddingBottom: 56,
    paddingHorizontal: 56,
    lineHeight: 1.45,
  },
  // 표지
  cover: {
    backgroundColor: C.bg,
    color: C.ink,
    fontFamily: "NotoSansKR",
    paddingTop: 180,
    paddingHorizontal: 56,
    minHeight: "100%",
  },
  coverEyebrow: {
    fontSize: 10,
    color: C.inkMute,
    textTransform: "uppercase",
    letterSpacing: 2,
    marginBottom: 16,
  },
  coverTitle: {
    fontSize: 36,
    color: C.ink,
    marginBottom: 14,
    lineHeight: 1.18,
  },
  coverDates: {
    fontSize: 14,
    color: C.inkDim,
    marginBottom: 6,
  },
  coverMeta: {
    fontSize: 11,
    color: C.inkMute,
  },
  coverAccent: {
    width: 64,
    height: 6,
    marginTop: 28,
    borderRadius: 3,
  },
  // Day 페이지
  dayHeader: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
    marginBottom: 18,
  },
  dayNumber: {
    fontSize: 10,
    color: C.inkMute,
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  dayDate: {
    fontSize: 18,
    color: C.ink,
  },
  journalBlock: {
    backgroundColor: "#F6F7F9",
    padding: 12,
    borderRadius: 4,
    marginBottom: 18,
  },
  journalLabel: {
    fontSize: 9,
    color: C.inkMute,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  journalText: {
    fontSize: 11,
    color: C.ink,
    lineHeight: 1.55,
  },
  itemRow: {
    flexDirection: "row",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  itemIndex: {
    width: 24,
    fontSize: 12,
    color: C.inkMute,
  },
  itemBody: {
    flex: 1,
  },
  itemName: {
    fontSize: 12,
    color: C.ink,
    marginBottom: 3,
  },
  itemMeta: {
    fontSize: 9,
    color: C.inkMute,
    marginBottom: 4,
  },
  itemRating: {
    fontSize: 10,
    color: C.amber,
    marginBottom: 4,
  },
  itemMemo: {
    fontSize: 10,
    color: C.inkDim,
  },
  emptyDay: {
    fontSize: 11,
    color: C.inkMute,
    paddingVertical: 12,
  },
  pageFooter: {
    position: "absolute",
    bottom: 28,
    left: 56,
    right: 56,
    fontSize: 8,
    color: C.inkMute,
    textAlign: "center",
  },
});

type TripPDFData = {
  title: string;
  startDate: string; // ISO
  endDate: string; // ISO
  timezone: string;
  coverColor: string | null;
  days: Array<{
    order: number; // 0-based Day index
    date: string; // ISO
    title: string | null;
    notes: string | null;
    items: Array<{
      placeName: string;
      placeAddress: string | null;
      startTime: string | null; // "HH:mm"
      durationMin: number | null;
      rating: number | null;
      visitedAt: string | null;
      memo: string | null;
    }>;
  }>;
};

function fmtDate(iso: string) {
  const d = new Date(iso);
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const wd = ["일", "월", "화", "수", "목", "금", "토"][d.getUTCDay()];
  return `${m}.${day} ${wd}`;
}

function fmtRating(r: number | null) {
  if (r == null) return "";
  // PDF 에 "★★★★☆" — react-pdf 가 unicode star 렌더 OK (NotoSansKR fallback).
  return "★".repeat(r) + "☆".repeat(5 - r);
}

export function TripPDF({ trip }: { trip: TripPDFData }) {
  const accent = trip.coverColor ?? C.cyan;
  return (
    <Document title={trip.title}>
      {/* 표지 */}
      <Page size="A4" style={s.page}>
        <View style={s.cover}>
          <Text style={s.coverEyebrow}>Trip Journal</Text>
          <Text style={s.coverTitle}>{trip.title}</Text>
          <Text style={s.coverDates}>
            {fmtDate(trip.startDate)} – {fmtDate(trip.endDate)}
          </Text>
          <Text style={s.coverMeta}>{trip.timezone}</Text>
          <View style={[s.coverAccent, { backgroundColor: accent }]} />
        </View>
        <Text
          style={s.pageFooter}
          render={({ pageNumber, totalPages }) =>
            `${pageNumber} / ${totalPages}`
          }
          fixed
        />
      </Page>

      {/* Day 페이지들 */}
      {trip.days.map((day) => (
        <Page key={day.order} size="A4" style={s.page}>
          <View style={s.dayHeader}>
            <Text style={s.dayNumber}>
              Day {String(day.order + 1).padStart(2, "0")}
            </Text>
            <Text style={s.dayDate}>
              {fmtDate(day.date)}
              {day.title ? ` · ${day.title}` : ""}
            </Text>
          </View>

          {day.notes && day.notes.trim().length > 0 && (
            <View style={s.journalBlock}>
              <Text style={s.journalLabel}>오늘 일기</Text>
              <Text style={s.journalText}>{day.notes}</Text>
            </View>
          )}

          {day.items.length === 0 ? (
            <Text style={s.emptyDay}>이 날은 비워졌습니다.</Text>
          ) : (
            day.items.map((it, i) => (
              <View key={i} style={s.itemRow} wrap={false}>
                <Text style={s.itemIndex}>{i + 1}.</Text>
                <View style={s.itemBody}>
                  <Text style={s.itemName}>{it.placeName}</Text>
                  {(it.startTime || it.placeAddress) && (
                    <Text style={s.itemMeta}>
                      {[
                        it.startTime
                          ? `${it.startTime}${it.durationMin ? ` (+${it.durationMin}m)` : ""}`
                          : null,
                        it.placeAddress,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  )}
                  {it.rating != null && (
                    <Text style={s.itemRating}>{fmtRating(it.rating)}</Text>
                  )}
                  {it.memo && <Text style={s.itemMemo}>“{it.memo}”</Text>}
                </View>
              </View>
            ))
          )}

          <Text
            style={s.pageFooter}
            render={({ pageNumber, totalPages }) =>
              `${pageNumber} / ${totalPages}`
            }
            fixed
          />
        </Page>
      ))}
    </Document>
  );
}
