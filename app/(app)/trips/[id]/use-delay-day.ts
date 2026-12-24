import { useCallback } from "react";
import { bookingEventsOn, reservedFor, wallClockNow } from "@/lib/booking-time";
import { delayRest, minutesLabel } from "@/lib/day-plan";
import { haptic } from "@/lib/haptic";
import { useUpdateDayItem, type TripDetail } from "@/lib/hooks/use-trip-data";
import { useToast } from "@/lib/toast";
import { stayMinutes } from "./plan-view-helpers";

type Day = TripDetail["days"][number];

/** 오늘 남은 일정을 minutes 만큼 늦추면 — 항목 id → 새 시각. 예약한 곳은 그 시각 그대로 */
export function delayedTimes(trip: TripDetail, day: Day, minutes: number, now: string) {
  const booked = bookingEventsOn(trip.bookings, day.date.slice(0, 10)).map((e) => e.booking);
  const fixed = new Set(
    day.items
      .filter((it) => {
        const p = trip.places.find((x) => x.id === it.placeId);
        return reservedFor(booked, [p?.name, p?.alias]);
      })
      .map((it) => it.id),
  );
  // 화면이 '지난 일정' 으로 치는 것과 같은 기준으로 — 소요를 안 적었으면 다음 일정까지. 떠난 곳이 딸려 오지 않게
  const items = day.items.map((it, i) => ({ ...it, durationMin: stayMinutes(day.items, i) }));
  return { list: [...delayRest(items, minutes, now, (id) => fixed.has(id))], fixed };
}

/** 늦잠·줄 서느라 밀렸을 때 — 남은 일정 시각을 한꺼번에 뒤로 */
export function useDelayDay(trip: TripDetail) {
  const { mutate } = useUpdateDayItem(trip.id);
  const { show } = useToast();
  return useCallback(
    (dayId: number, minutes = 30) => {
      const day = trip.days.find((d) => d.id === dayId);
      const now = wallClockNow(trip.timezone, new Date())?.slice(11, 16);
      if (!day || !now) return;
      const { list, fixed } = delayedTimes(trip, day, minutes, now);
      if (list.length === 0) {
        show({ variant: "info", title: "늦출 일정이 없어", description: "남은 일정에 시각이 없거나, 더 늦추면 예약 시각에 걸려" });
        return;
      }
      const before = new Map(day.items.map((it) => [it.id, it.startTime]));
      for (const [id, startTime] of list) mutate({ id, startTime });
      haptic();
      const kept = day.items.some((it) => it.startTime && !it.visitedAt && it.startTime > now && fixed.has(it.id));
      show({
        variant: "success",
        title: `남은 ${list.length}곳을 ${minutesLabel(minutes)}씩 늦췄어`,
        description: kept ? "예약한 곳은 시각 그대로야" : undefined,
        duration: 6000,
        action: { label: "되돌리기", onClick: () => list.forEach(([id]) => mutate({ id, startTime: before.get(id) ?? null })) },
      });
    },
    [trip, mutate, show],
  );
}
