"use client";

// 홈에 있는 동안 여행 화면 코드를 미리 읽어 둠 — 처음 여행을 누를 때 코드부터 읽느라 멈칫하던 것
import { useEffect } from "react";
import { idleLoad } from "@/lib/idle-load";

const load = () => import("./trips/[id]/trip-detail").then((m) => idleLoad(...m.REST));

export function WarmTrip() {
  useEffect(() => idleLoad(load), []);
  return null;
}
