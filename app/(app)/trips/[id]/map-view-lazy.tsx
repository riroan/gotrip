"use client";

// MapView 의 client-only lazy export. trip-detail / today-view / map-fullscreen
// 세 곳이 모두 같은 dynamic import + loading skeleton 을 갖고 있어 통합.
// 호출하는 wrapper 가 height/border 를 결정하므로 loading 은 단순한 fill placeholder.
import type { ComponentProps } from "react";
import dynamic from "next/dynamic";
import { MapErrorBoundary } from "@/components/map-error-boundary";

const MapViewDynamic = dynamic(
  () => import("./map-view").then((m) => m.MapView),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full bg-[var(--color-surface)] flex items-center justify-center text-caption text-[var(--color-text-3)]">
        지도 로딩 중…
      </div>
    ),
  },
);

export function LazyMapView(props: ComponentProps<typeof MapViewDynamic>) {
  return (
    <MapErrorBoundary hint="길찾기는 그대로 돼">
      <MapViewDynamic {...props} />
    </MapErrorBoundary>
  );
}
