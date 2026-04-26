import { useEffect, useState } from "react";
import { View, Pressable, Modal, Alert } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Label, Textarea } from "@/components/Input";
import { Button } from "@/components/Button";
import { AppBottomSheet } from "@/components/AppBottomSheet";
import { Title, BodyS, Text } from "@/components/Text";
import {
  useUpdateDayItem,
  tripDetailKey,
  type TripDayItem,
  type TripPlace,
  type TripDetail,
} from "@/lib/trips";
import { ApiError } from "@/lib/api";
import { fmtHm, parseHm } from "@/lib/format";
import { colors, radii } from "@/lib/theme";

// 분 → "1시간 30분" / "30분" / "" 표시용.
function fmtDuration(min: number): string {
  if (min <= 0) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

// "HH:mm" → 자정으로부터 분. 충돌 검사 등 산술 용.
function hmToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

// 같은 Day 안의 다른 items 와 [start, start+duration) 가 겹치는지 검사.
// 겹치면 첫 충돌 item 반환, 없으면 null. duration 없으면 instant (point).
function findTimeConflict(
  startTime: string | null,
  durationMin: number | null,
  siblings: TripDayItem[],
  excludeId: number,
): TripDayItem | null {
  if (!startTime) return null;
  const aS = hmToMin(startTime);
  const aE = aS + (durationMin ?? 0);
  for (const s of siblings) {
    if (s.id === excludeId) continue;
    if (!s.startTime) continue;
    const bS = hmToMin(s.startTime);
    const bE = bS + (s.durationMin ?? 0);
    // 점(0min)끼리는 같은 시각만 충돌.
    if (aE === aS && bE === bS) {
      if (aS === bS) return s;
      continue;
    }
    if (aS < bE && aE > bS) return s;
  }
  return null;
}

// "minutes" 를 picker 가 받는 Date (시:분) 로. 24시간 cap.
function minutesToDate(min: number): Date {
  const d = new Date();
  const safe = Math.max(0, Math.min(min, 23 * 60 + 59));
  d.setHours(Math.floor(safe / 60), safe % 60, 0, 0);
  return d;
}

// DayItem 시간 / 소요시간 / 메모 편집 sheet — 웹 day-item-dialog.tsx 의 RN 포트.
export function DayItemSheet({
  tripId,
  state,
  onClose,
}: {
  tripId: number;
  state: { item: TripDayItem; place: TripPlace } | null;
  onClose: () => void;
}) {
  const updateMut = useUpdateDayItem(tripId);
  const qc = useQueryClient();

  const [hasTime, setHasTime] = useState(false);
  const [time, setTime] = useState<Date>(new Date());
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  // 소요시간 — null = 미지정, 숫자(분) = 지정.
  const [durationMin, setDurationMin] = useState<number | null>(null);
  const [durationPickerOpen, setDurationPickerOpen] = useState(false);
  const [memo, setMemo] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    const it = state.item;
    setHasTime(!!it.startTime);
    setTime(parseHm(it.startTime));
    setDurationMin(it.durationMin ?? null);
    setMemo(it.memo ?? "");
    setErrorText(null);
  }, [state]);

  const pending = updateMut.isPending;

  // 같은 Day 의 다른 items 와 시간 충돌 검사. 차단 X — 경고만 (사용자 결정).
  function checkConflict(): TripDayItem | null {
    if (!state) return null;
    const trip = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
    if (!trip) return null;
    const day = trip.days.find((d) =>
      d.items.some((it) => it.id === state.item.id),
    );
    if (!day) return null;
    return findTimeConflict(
      hasTime ? fmtHm(time) : null,
      durationMin,
      day.items,
      state.item.id,
    );
  }

  async function persist() {
    if (!state) return;
    try {
      await updateMut.mutateAsync({
        id: state.item.id,
        startTime: hasTime ? fmtHm(time) : null,
        durationMin,
        memo: memo.trim() || null,
      });
      onClose();
    } catch (e) {
      setErrorText(
        e instanceof ApiError
          ? e.message
          : "네트워크 오류 — 잠시 후 다시 시도해줘.",
      );
    }
  }

  async function submit() {
    if (!state) return;
    setErrorText(null);
    const conflict = checkConflict();
    if (conflict) {
      const range = (() => {
        const start = conflict.startTime ?? "";
        if (!conflict.durationMin || !start) return start;
        // "HH:mm" + 분 → "HH:mm ~ HH:mm" 으로 변환.
        const [sh, sm] = start.split(":").map(Number);
        const total = sh * 60 + sm + conflict.durationMin;
        const eh = Math.floor((total % (24 * 60)) / 60);
        const em = total % 60;
        const pad = (n: number) => String(n).padStart(2, "0");
        return `${start} ~ ${pad(eh)}:${pad(em)}`;
      })();
      Alert.alert(
        "시간이 겹쳐",
        `같은 Day 의 다른 일정과 시간이 겹쳐: ${range}\n\n그래도 저장할까?`,
        [
          { text: "취소", style: "cancel" },
          { text: "저장", onPress: () => void persist() },
        ],
      );
      return;
    }
    await persist();
  }

  return (
    <AppBottomSheet visible={!!state} onClose={onClose}>
      <View>
        <Title numberOfLines={1}>{state?.place.name ?? ""}</Title>
        {!!state?.place.address && (
          <BodyS
            numberOfLines={1}
            style={{ color: colors.text3, marginTop: 2, fontSize: 12 }}
          >
            {state.place.address}
          </BodyS>
        )}
      </View>

      {/* 시작 시간 — picker 박스 + 박스 옆 텍스트만 지우기 (같은 행, 텍스트 높이). */}
      <View>
        <Label optional>시작 시간</Label>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable
            onPress={() => {
              if (!hasTime) setHasTime(true);
              setTimePickerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              hasTime ? `시작 시간 ${fmtHm(time)} 변경` : "시작 시간 추가"
            }
            style={({ pressed }) => [
              {
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                height: 48,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.surface,
                paddingHorizontal: 12,
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text
              preset="body"
              style={{
                flex: 1,
                color: hasTime ? colors.text : colors.text4,
                fontFamily: "GeistMono",
                fontWeight: "600",
              }}
            >
              {hasTime ? fmtHm(time) : "시간 없음 — 탭해서 추가"}
            </Text>
          </Pressable>
          {hasTime && (
            <Pressable
              onPress={() => setHasTime(false)}
              accessibilityRole="button"
              accessibilityLabel="시작 시간 지우기"
              hitSlop={12}
              style={({ pressed }) => [
                { paddingLeft: 24 },
                pressed && { opacity: 0.5 },
              ]}
            >
              <BodyS style={{ color: colors.text3 }}>지우기</BodyS>
            </Pressable>
          )}
        </View>
      </View>

      {/* native time picker — bottom sheet 스타일 모달. */}
      <Modal
        visible={timePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setTimePickerOpen(false)}
      >
        <Pressable
          onPress={() => setTimePickerOpen(false)}
          style={{
            flex: 1,
            backgroundColor: colors.backdrop,
            justifyContent: "flex-end",
          }}
        >
          <Pressable
            style={{
              backgroundColor: colors.overlay,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              paddingTop: 8,
              paddingBottom: 24,
            }}
          >
            {/* handle bar — 시각용 (외부 backdrop 탭으로 닫힘). */}
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.line2,
                alignSelf: "center",
                marginBottom: 8,
              }}
            />
            {/* header — 타이틀 + 완료 */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 20,
                paddingVertical: 8,
              }}
            >
              <Title>시작 시간</Title>
              <Pressable
                onPress={() => setTimePickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="시작 시간 설정 완료"
                hitSlop={8}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <BodyS style={{ color: colors.cyan, fontWeight: "600" }}>
                  완료
                </BodyS>
              </Pressable>
            </View>
            <DateTimePicker
              value={time}
              mode="time"
              display="spinner"
              onChange={(_e, d) => d && setTime(d)}
              themeVariant="dark"
              textColor={colors.text}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* 소요 시간 — picker 박스 + 박스 옆 텍스트만 지우기 (같은 행, 텍스트 높이). */}
      <View>
        <Label optional>소요시간</Label>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable
            onPress={() => {
              if (durationMin == null) setDurationMin(60);
              setDurationPickerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              durationMin != null && durationMin > 0
                ? `소요시간 ${fmtDuration(durationMin)} 변경`
                : "소요시간 추가"
            }
            style={({ pressed }) => [
              {
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                height: 48,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.surface,
                paddingHorizontal: 12,
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text
              preset="body"
              style={{
                flex: 1,
                color: durationMin != null ? colors.text : colors.text4,
                fontFamily: "GeistMono",
                fontWeight: "600",
              }}
            >
              {durationMin != null && durationMin > 0
                ? fmtDuration(durationMin)
                : "소요시간 없음 — 탭해서 추가"}
            </Text>
          </Pressable>
          {durationMin != null && (
            <Pressable
              onPress={() => setDurationMin(null)}
              accessibilityRole="button"
              accessibilityLabel="소요시간 지우기"
              hitSlop={12}
              style={({ pressed }) => [
                { paddingLeft: 24 },
                pressed && { opacity: 0.5 },
              ]}
            >
              <BodyS style={{ color: colors.text3 }}>지우기</BodyS>
            </Pressable>
          )}
        </View>
      </View>

      {/* duration picker — countdown 모드. iOS 만 native 시:분 spinner 지원. */}
      <Modal
        visible={durationPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDurationPickerOpen(false)}
      >
        <Pressable
          onPress={() => setDurationPickerOpen(false)}
          style={{
            flex: 1,
            backgroundColor: colors.backdrop,
            justifyContent: "flex-end",
          }}
        >
          <Pressable
            style={{
              backgroundColor: colors.overlay,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              paddingTop: 8,
              paddingBottom: 24,
            }}
          >
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.line2,
                alignSelf: "center",
                marginBottom: 8,
              }}
            />
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 20,
                paddingVertical: 8,
              }}
            >
              <Title>소요시간</Title>
              <Pressable
                onPress={() => setDurationPickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="소요시간 설정 완료"
                hitSlop={8}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <BodyS style={{ color: colors.cyan, fontWeight: "600" }}>
                  완료
                </BodyS>
              </Pressable>
            </View>
            <DateTimePicker
              value={minutesToDate(durationMin ?? 60)}
              mode="countdown"
              display="spinner"
              onChange={(_e, d) => {
                if (!d) return;
                setDurationMin(d.getHours() * 60 + d.getMinutes());
              }}
              themeVariant="dark"
              textColor={colors.text}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* 메모 */}
      <View>
        <Label optional>메모</Label>
        <Textarea value={memo} onChangeText={setMemo} rows={3} />
      </View>

      {errorText && (
        <BodyS style={{ color: colors.danger }}>{errorText}</BodyS>
      )}

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button variant="tonal" onPress={onClose} disabled={pending}>
          취소
        </Button>
        <Button full loading={pending} onPress={submit} className="flex-1">
          저장
        </Button>
      </View>
    </AppBottomSheet>
  );
}
