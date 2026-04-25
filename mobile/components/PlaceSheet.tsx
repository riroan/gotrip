import { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import type { BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import { useQueryClient } from "@tanstack/react-query";
import { Input, Label, Textarea } from "@/components/Input";
import { Button } from "@/components/Button";
import {
  useCreatePlace,
  useUpdatePlace,
  useLayoutMutation,
  buildLayoutWithAppendedPlace,
  tripDetailKey,
  type TripDetail,
  type TripPlace,
} from "@/lib/trips";
import { ApiError } from "@/lib/api";

type Mode =
  | { kind: "create"; dayId: number }
  | { kind: "edit"; place: TripPlace };

type Category = "food" | "sight" | "cafe" | "stay" | "etc";

const CATEGORIES: Array<{ key: Category; label: string; dot: string }> = [
  { key: "food", label: "식당", dot: "#ff7a99" },
  { key: "sight", label: "관광", dot: "#6dd39b" },
  { key: "cafe", label: "카페", dot: "#f5b041" },
  { key: "stay", label: "숙소", dot: "#a78bfa" },
  { key: "etc", label: "기타", dot: "#8a93a8" },
];

// 장소 추가 / 편집 sheet — 웹 place-dialog.tsx 의 RN 포트.
// 검색(Google Places) 은 후속에 추가 — 일단 수동 입력만.
export function PlaceSheet({
  tripId,
  state,
  onClose,
}: {
  tripId: number;
  state: Mode | null;
  onClose: () => void;
}) {
  const ref = useRef<BottomSheetModal>(null);
  const qc = useQueryClient();
  const createMut = useCreatePlace(tripId);
  const updateMut = useUpdatePlace(tripId);
  const layoutMut = useLayoutMutation(tripId);

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState<Category>("etc");
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  // open 시 form 초기화 + sheet present.
  useEffect(() => {
    if (!state) {
      ref.current?.dismiss();
      return;
    }
    if (state.kind === "create") {
      setName("");
      setAddress("");
      setCategory("etc");
      setLink("");
      setNotes("");
    } else {
      const p = state.place;
      setName(p.name);
      setAddress(p.address ?? "");
      setCategory((p.category as Category) ?? "etc");
      setLink(p.link ?? "");
      setNotes(p.notes ?? "");
    }
    setErrorText(null);
    ref.current?.present();
  }, [state]);

  const targetDayLabel = useMemo(() => {
    if (state?.kind !== "create") return null;
    const trip = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
    const day = trip?.days.find((d) => d.id === state.dayId);
    return day ? `Day ${day.order + 1}` : "Day";
  }, [state, qc, tripId]);

  const isEdit = state?.kind === "edit";
  const pending =
    createMut.isPending || updateMut.isPending || layoutMut.isPending;
  const canSubmit = name.trim().length > 0 && !pending;

  async function submit() {
    if (!state || !canSubmit) return;
    setErrorText(null);
    const payload = {
      name: name.trim(),
      address: address.trim() || null,
      category,
      link: link.trim() || null,
      notes: notes.trim() || null,
    };
    try {
      if (state.kind === "edit") {
        await updateMut.mutateAsync({ id: state.place.id, ...payload });
      } else {
        const created = await createMut.mutateAsync(payload);
        // 새 Place 를 target Day 끝에 DayItem 으로.
        const trip = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
        if (trip) {
          const layout = buildLayoutWithAppendedPlace(
            trip,
            state.dayId,
            created.id,
          );
          await layoutMut.mutateAsync(layout);
        }
        // 캐시 강제 갱신 — Place + DayItem 둘 다 최신화.
        qc.invalidateQueries({ queryKey: tripDetailKey(tripId) });
      }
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
          <Text
            style={{
              color: "#f4f6fa",
              fontFamily: "Geist",
              fontWeight: "700",
              fontSize: 17,
            }}
          >
            {isEdit
              ? "장소 편집"
              : `${targetDayLabel ?? "Day"} 에 장소 추가`}
          </Text>

          <View>
            <Label>이름</Label>
            <Input
              value={name}
              onChangeText={setName}
              placeholder="예) 이노다 커피"
              autoFocus={!isEdit}
              maxLength={100}
            />
          </View>

          <View>
            <Label optional>주소</Label>
            <Input
              value={address}
              onChangeText={setAddress}
              placeholder="예) 京都市中京区"
            />
          </View>

          <View>
            <Label>카테고리</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {CATEGORIES.map((c) => {
                const active = category === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={({ pressed }) => [
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        paddingHorizontal: 12,
                        height: 32,
                        borderRadius: 9999,
                        borderWidth: 1,
                        borderColor: active ? "#c7ccd9" : "#1f2a41",
                        backgroundColor: active ? "#1a2438" : "transparent",
                      },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 9999,
                        backgroundColor: c.dot,
                      }}
                    />
                    <Text
                      style={{
                        color: active ? "#f4f6fa" : "#8a93a8",
                        fontFamily: "Geist",
                        fontWeight: "600",
                        fontSize: 12,
                      }}
                    >
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View>
            <Label optional>링크</Label>
            <Input
              value={link}
              onChangeText={setLink}
              placeholder="https://…"
              autoCapitalize="none"
              keyboardType="url"
              inputMode="url"
            />
          </View>

          <View>
            <Label optional>메모</Label>
            <Textarea value={notes} onChangeText={setNotes} rows={3} />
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
              disabled={!canSubmit}
              onPress={submit}
              className="flex-1"
            >
              {isEdit ? "저장" : "추가"}
            </Button>
          </View>
        </BottomSheetScrollView>
      </KeyboardAvoidingView>
    </BottomSheetModal>
  );
}
