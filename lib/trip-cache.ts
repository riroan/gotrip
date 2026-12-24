// 여행 데이터로 셈한 값을 그 데이터가 바뀔 때까지 기억. 서버에서 받은 여행은 고치지 않고 새로 만들어 바꾸므로
// (캐시 갱신은 늘 새 객체) 날·장소·예약 배열이 그대로면 답도 그대로.
type Parts = { days: object; places: object; bookings?: object };

export function perTrip<K, V>(): (trip: Parts, key: K, make: () => V) => V {
  const byDays = new WeakMap<object, { places: object; bookings?: object; values: Map<K, V> }>();
  return (trip, key, make) => {
    let c = byDays.get(trip.days);
    if (!c || c.places !== trip.places || c.bookings !== trip.bookings)
      byDays.set(trip.days, (c = { places: trip.places, bookings: trip.bookings, values: new Map() }));
    if (!c.values.has(key)) c.values.set(key, make());
    return c.values.get(key)!;
  };
}
