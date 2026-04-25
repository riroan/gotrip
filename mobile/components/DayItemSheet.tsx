import { useEffect, useRef, useState } from "react";
import { View, Pressable } from "react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Input, Label, Textarea } from "@/components/Input";
import { Button } from "@/components/Button";
import { AppBottomSheet } from "@/components/AppBottomSheet";
import { Title, BodyS, Meta, Text } from "@/components/Text";
import {
  useUpdateDayItem,
  type TripDayItem,
  type TripPlace,
} from "@/lib/trips";
import { ApiError } from "@/lib/api";
import { fmtHm, parseHm } from "@/lib/format";
import { colors, radii } from "@/lib/theme";

// 자주 쓰는 소요시간 preset — 모바일 텍스트 진입 마찰 큼.
const DURATION_PRESETS = [
  { label: "30분", value: 30 },
  { label: "1시간", value: 60 },
  { label: "1.5시간", value: 90 },
  { label: "2시간", value: 120 },
  { label: "3시간", value: 180 },
] as const;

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
  const ref = useRef<BottomSheetModal>(null);
  const updateMut = useUpdateDayItem(tripId);

  const [hasTime, setHasTime] = useState(false);
  const [time, setTime] = useState<Date>(new Date());
  const [duration, setDuration] = useState("");
  const [memo, setMemo] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!state) {
      ref.current?.dismiss();
      return;
    }
    const it = state.item;
    setHasTime(!!it.startTime);
    setTime(parseHm(it.startTime));
    setDuration(it.durationMin != null ? String(it.durationMin) : "");
    setMemo(it.memo ?? "");
    setErrorText(null);
    ref.current?.present();
  }, [state]);

  const pending = updateMut.isPending;

  async function submit() {
    if (!state) return;
    setErrorText(null);
    const durationParsed = duration.trim();
    const durationNum =
      durationParsed === "" ? null : Number.parseInt(durationParsed, 10);
    if (
      durationNum !== null &&
      (!Number.isFinite(durationNum) || durationNum < 0)
    ) {
      setErrorText("소요시간은 0 이상 분 단위 숫자.");
      return;
    }
    try {
      await updateMut.mutateAsync({
        id: state.item.id,
        startTime: hasTime ? fmtHm(time) : null,
        durationMin: durationNum,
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

  return (
    <AppBottomSheet ref={ref} onDismiss={onClose}>
      <View>
        <Title numberOfLines={1}>{state?.place.name ?? ""}</Title>
        <Meta style={{ marginTop: 2 }}>시간 · 소요시간 · 메모</Meta>
      </View>

      {/* 시작 시간 */}
      <View>
        <Label optional>시작 시간</Label>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            height: 48,
            borderRadius: radii.md,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            paddingHorizontal: 14,
            gap: 12,
          }}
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
            {hasTime ? fmtHm(time) : "시간 없음"}
          </Text>
          {hasTime ? (
            <DateTimePicker
              value={time}
              mode="time"
              display="compact"
              onChange={(_e, d) => d && setTime(d)}
              themeVariant="dark"
            />
          ) : (
            <Button variant="tonal" size="sm" onPress={() => setHasTime(true)}>
              시간 추가
            </Button>
          )}
          {hasTime && (
            <Button variant="ghost" size="sm" onPress={() => setHasTime(false)}>
              지우기
            </Button>
          )}
        </View>
      </View>

      {/* 소요 시간 — preset chip + 직접 입력. */}
      <View>
        <Label optional>소요시간 (분)</Label>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 6,
            marginBottom: 8,
          }}
        >
          {DURATION_PRESETS.map((p) => {
            const active = duration === String(p.value);
            return (
              <Pressable
                key={p.value}
                onPress={() => setDuration(String(p.value))}
                style={({ pressed }) => [
                  {
                    paddingHorizontal: 12,
                    height: 32,
                    borderRadius: radii.pill,
                    borderWidth: 1,
                    borderColor: active ? colors.text2 : colors.line,
                    backgroundColor: active ? colors.elevated : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <BodyS
                  style={{
                    color: active ? colors.text : colors.text3,
                    fontWeight: "600",
                    fontSize: 12,
                  }}
                >
                  {p.label}
                </BodyS>
              </Pressable>
            );
          })}
        </View>
        <Input
          value={duration}
          onChangeText={setDuration}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="직접 입력 (분)"
          maxLength={4}
        />
      </View>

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
