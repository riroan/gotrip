"use client";

// 여행 화면의 시트들 — 열 때만 필요해서 첫 화면 JS 에서 빼 둠 (화면이 뜬 뒤 쉬는 틈에 하나씩 미리 받음)
import { lazySheet } from "@/components/ui/lazy-sheet";

type Openable = { open: boolean; onOpenChange: (v: boolean) => void };
const isOpen = (p: Openable) => p.open;
const close = (p: Openable) => p.onOpenChange(false);

export const DayItemDialog = lazySheet(() => import("./day-item-dialog").then((m) => m.DayItemDialog), isOpen, close);
export const PlaceDialog = lazySheet(() => import("./place-dialog").then((m) => m.PlaceDialog), isOpen, close);
export const MapFullscreenDialog = lazySheet(() => import("./map-fullscreen").then((m) => m.MapFullscreenDialog), isOpen, close);
export const TripSearchSheet = lazySheet(() => import("./trip-search-sheet").then((m) => m.default), isOpen, close);
export const BookingDialog = lazySheet(() => import("./booking-dialog").then((m) => m.BookingDialog), isOpen, close);
export const PickNowSheet = lazySheet(() => import("./pick-now-sheet").then((m) => m.PickNowSheet), isOpen, close);
export const SpreadSheet = lazySheet(() => import("./spread-sheet").then((m) => m.SpreadSheet), isOpen, close);
export const CitySpotsSheet = lazySheet(() => import("./city-spots-sheet").then((m) => m.CitySpotsSheet), (p) => !!p.open, (p) => p.onClose());
export const OutlineSheet = lazySheet(() => import("./outline-sheet").then((m) => m.OutlineSheet), (p) => !!p.open, (p) => p.onClose());
export const DaySwapSheet = lazySheet(() => import("./day-swap-sheet").then((m) => m.DaySwapSheet), (p) => p.dayId != null, close as never);
export const StayCompareSheet = lazySheet(() => import("./stay-compare-sheet").then((m) => m.StayCompareSheet), (p) => p.open, (p) => p.onClose());
export const CalendarSheet = lazySheet(() => import("./calendar-sheet").then((m) => m.CalendarSheet), isOpen, close);
export const LocalGuideSheet = lazySheet(() => import("./local-guide-sheet").then((m) => m.default), isOpen, close);
export const SharedSpotSheet = lazySheet(() => import("./shared-spot-sheet").then((m) => m.SharedSpotSheet), (p) => !!p.spot, (p) => p.onClose());
export const RecommendSheet = lazySheet(() => import("./recommend-sheet").then((m) => m.RecommendSheet), isOpen, close);
