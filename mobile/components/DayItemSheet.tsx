import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import type { BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Input, Label, Textarea } from "@/components/Input";
import { Button } from "@/components/Button";
import {
  useUpdateDayItem,
  type TripDayItem,
  type TripPlace,
} from "@/lib/trips";
import { ApiError } from "@/lib/api";

// "HH:mm" → Date (오늘 + HH:mm 시간만), Date → "HH:mm".
function timeStrToDate(s: string | null): Date {
  const d = new Date();
  if (s && /^\d{2}:\d{2}$/.test(s)) {
    const [h, m] = s.split(":").map(Number);
    d.setHours(h, m, 0, 0);
  } else {
    d.setHours(9, 0, 0, 0);
  }
  return d;
}
function dateToTimeStr(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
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
    setTime(timeStrToDate(it.startTime));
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
    if (durationNum !== null && (!Number.isFinite(durationNum) || durationNum < 0)) {
      setErrorText("소요시간은 0 이상 분 단위 숫자.");
      return;
    }
    try {
      await updateMut.mutateAsync({
        id: state.item.id,
        startTime: hasTime ? dateToTimeStr(time) : null,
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
    <BottomSheetModal
      ref={ref}
      onDismiss={onClose}
      enableDynamicSizing
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      backgroundStyle={{ backgroundColor: "#243049" }}
      handleIndicatorStyle={{ backgroundColor: "#2c3a58" }}
      backdropComponent={(props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop
          {...props}
          disappearsOnIndex={-1}
          appearsOnIndex={0}
          opacity={0.6}
          pressBehavior="close"
        />
      )}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <BottomSheetScrollView
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 8,
            paddingBottom: 32,
            gap: 18,
          }}
        >
          <View>
            <Text
              style={{
                color: "#f4f6fa",
                fontFamily: "Geist",
                fontWeight: "700",
                fontSize: 17,
              }}
              numberOfLines={1}
            >
              {state?.place.name ?? ""}
            </Text>
            <Text
              style={{
                color: "#8a93a8",
                fontFamily: "Geist",
                fontSize: 12,
                marginTop: 2,
              }}
            >
              시간 · 소요시간 · 메모
            </Text>
          </View>

          {/* 시작 시간 */}
          <View>
            <Label optional>시작 시간</Label>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                height: 48,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: "#1f2a41",
                backgroundColor: "#121a2b",
                paddingHorizontal: 14,
                gap: 12,
              }}
            >
              <Text
                style={{
                  flex: 1,
                  color: hasTime ? "#f4f6fa" : "#525c73",
                  fontFamily: "GeistMono",
                  fontSize: 15,
                  fontWeight: "600",
                }}
              >
                {hasTime ? dateToTimeStr(time) : "시간 없음"}
              </Text>
              {hasTime ? (
                <DateTimePicker
                  value={time}
                  mode="time"
                  display="compact"
                  is24Hour
                  onChange={(_e, d) => d && setTime(d)}
                  themeVariant="dark"
                />
              ) : (
                <Button
                  variant="tonal"
                  size="sm"
                  onPress={() => setHasTime(true)}
                >
                  시간 추가
                </Button>
              )}
              {hasTime && (
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => setHasTime(false)}
                >
                  지우기
                </Button>
              )}
            </View>
          </View>

          {/* 소요 시간 */}
          <View>
            <Label optional>소요시간 (분)</Label>
            <Input
              value={duration}
              onChangeText={setDuration}
              keyboardType="number-pad"
              inputMode="numeric"
              placeholder="예) 90"
              maxLength={4}
            />
          </View>

          {/* 메모 */}
          <View>
            <Label optional>메모</Label>
            <Textarea value={memo} onChangeText={setMemo} rows={3} />
          </View>

          {errorText && (
            <Text style={{ color: "#ff7a99", fontSize: 13 }}>{errorText}</Text>
          )}

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button variant="tonal" onPress={onClose} disabled={pending}>
              취소
            </Button>
            <Button
              full
              loading={pending}
              onPress={submit}
              className="flex-1"
            >
              저장
            </Button>
          </View>
        </BottomSheetScrollView>
      </KeyboardAvoidingView>
    </BottomSheetModal>
  );
}
