"use client";

// 여행 더보기 메뉴 — 여행 정보 수정 / 텍스트(카톡 등) / 읽기 전용 링크(로그인 없이 일정만) / 링크 끄기.
import { CalendarSheet, RecommendSheet } from "./sheets";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, EllipsisVertical, Link2, Link2Off, Map as MapIcon, Pencil, Share, Star } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, iconButtonClass, useConfirm } from "@/components/ui";
import { tripKey, type TripDetail } from "@/lib/hooks/use-trip-data";
import { useShareText } from "@/lib/hooks/use-share-text";
import { useToast } from "@/lib/toast";
import { tripToText } from "@/lib/trip-share";
import { favorites } from "@/lib/recommend";

const icon = "w-4 h-4 shrink-0 text-[var(--color-text-3)]";

export function TripShareMenu({ trip, onOpenMap }: { trip: TripDetail; onOpenMap?: () => void }) {
  const qc = useQueryClient();
  const shareText = useShareText();
  const { show } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // MenuItem 은 onSelect 에서 기본 닫힘을 막으므로 직접 닫음
  const [open, setOpen] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [recommend, setRecommend] = useState(false);
  const canRecommend = useMemo(() => favorites(trip).length > 0, [trip]);
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  const setToken = (shareToken: string | null) =>
    qc.setQueryData<TripDetail>(tripKey(trip.id), (cur) => (cur ? { ...cur, shareToken } : cur));

  async function shareLink() {
    if (busy) return;
    setBusy(true);
    try {
      let token = trip.shareToken;
      if (!token) {
        const res = await fetch(`/api/trips/${trip.id}/share`, { method: "POST" });
        if (!res.ok) throw new Error();
        token = ((await res.json()) as { token: string }).token;
        setToken(token);
      }
      const url = `${location.origin}/s/${token}`;
      await shareText({
        title: `${trip.title} 일정`,
        text: `${trip.title} 일정 (읽기 전용)\n${url}`,
        copied: "공유 링크를 복사했어",
        copiedDescription: "링크가 있으면 누구나 일정을 볼 수 있어",
      });
    } catch {
      show({ variant: "error", title: "링크를 만들지 못했어", description: "연결 상태를 확인해줘" });
    } finally {
      setBusy(false);
    }
  }

  async function stopSharing() {
    const ok = await confirm({
      title: "공유 링크를 끌까?",
      description: "보낸 링크로는 더 이상 일정을 볼 수 없어. 다시 켜면 새 링크가 만들어져.",
      confirmLabel: "끄기",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/trips/${trip.id}/share`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      show({ variant: "error", title: "끄지 못했어", description: "연결 상태를 확인해줘" });
      return;
    }
    setToken(null);
    show({ variant: "success", title: "공유 링크를 껐어" });
  }

  return (
    <>
    <Menu open={open} onOpenChange={setOpen}>
      {/* 트리거에 disabled 를 걸지 않음 — 메뉴가 닫히는 중에 disabled 되면 Radix 가 body 의
          pointer-events:none 을 못 풀어 화면 전체가 안 눌렸음. 중복 실행은 busy 로 막음. */}
      <MenuTrigger asChild>
        <button type="button" aria-label="더보기 — 공유·여행 정보 수정" className={iconButtonClass("md", "relative")}>
          <EllipsisVertical aria-hidden className="w-5 h-5" />
          {/* 공유 링크가 켜져 있으면 작은 점 */}
          {trip.shareToken && (
            <span aria-hidden className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--color-cyan)]" />
          )}
        </button>
      </MenuTrigger>
      <MenuContent>
        {onOpenMap && (
          <MenuItem onSelect={run(onOpenMap)}>
            <MapIcon aria-hidden className={icon} />
            전체 지도
          </MenuItem>
        )}
        <MenuItem onSelect={run(() => router.push(`/trips/${trip.id}/edit`))}>
          <Pencil aria-hidden className={icon} />
          여행 정보 수정
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          onSelect={run(() =>
            shareText({
              title: trip.title,
              text: tripToText(trip),
              copied: "일정을 복사했어",
              copiedDescription: "메신저에 붙여넣기",
            }),
          )}
        >
          <Share aria-hidden className={icon} />
          일정을 글로 공유
        </MenuItem>
        {canRecommend && (
          <MenuItem onSelect={run(() => setRecommend(true))}>
            <Star aria-hidden className={icon} />
            좋았던 곳 추천하기
          </MenuItem>
        )}
        <MenuItem onSelect={run(shareLink)}>
          <Link2 aria-hidden className={icon} />
          {trip.shareToken ? "공유 링크 다시 보내기" : "읽기 전용 링크로 공유"}
        </MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={run(() => setCalendar(true))}>
          <CalendarPlus aria-hidden className={icon} />
          캘린더에 넣기
        </MenuItem>
        {trip.shareToken && (
          <>
            <MenuSeparator />
            <MenuItem tone="danger" onSelect={run(stopSharing)}>
              <Link2Off aria-hidden className="w-4 h-4 shrink-0" />
              공유 링크 끄기
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
    <CalendarSheet tripId={trip.id} open={calendar} onOpenChange={setCalendar} />
    <RecommendSheet trip={trip} open={recommend} onOpenChange={setRecommend} />
    </>
  );
}
