import { useEffect, useMemo, useState } from "react";
import { View, Pressable, ActivityIndicator } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Edit3 } from "lucide-react-native";
import { Input, Label, Textarea } from "@/components/Input";
import { Button } from "@/components/Button";
import { AppBottomSheet } from "@/components/AppBottomSheet";
import { Title, Body, BodyS, Meta } from "@/components/Text";
import {
  useCreatePlace,
  useUpdatePlace,
  useLayoutMutation,
  buildLayoutWithAppendedPlace,
  tripDetailKey,
  type TripDetail,
  type TripPlace,
} from "@/lib/trips";
import {
  usePlacesAutocomplete,
  inferCategory,
  type AutocompletePrediction,
} from "@/lib/places";
import { ApiError } from "@/lib/api";
import { colors, radii, strokeWidths } from "@/lib/theme";
import { CATEGORY_OPTIONS, type Category } from "@/lib/colors";

type Mode =
  | { kind: "create"; dayId: number }
  | { kind: "edit"; place: TripPlace };

// 장소 추가 / 편집 sheet — 웹 place-dialog.tsx 의 RN 포트.
export function PlaceSheet({
  tripId,
  state,
  onClose,
}: {
  tripId: number;
  state: Mode | null;
  onClose: () => void;
}) {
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
  // 검색 (create 모드)
  const [query, setQuery] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const places = usePlacesAutocomplete();

  // open 시 form 초기화.
  useEffect(() => {
    if (!state) return;
    if (state.kind === "create") {
      setName("");
      setAddress("");
      setCategory("etc");
      setLink("");
      setNotes("");
      setQuery("");
      setShowManual(false);
      places.clear();
    } else {
      const p = state.place;
      setName(p.name);
      setAddress(p.address ?? "");
      setCategory((p.category as Category) ?? "etc");
      setLink(p.link ?? "");
      setNotes(p.notes ?? "");
      setShowManual(true);
    }
    setErrorText(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // 검색어 변화 시 디바운스 후 호출.
  useEffect(() => {
    if (state?.kind !== "create" || showManual) return;
    places.search(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, state, showManual]);

  const targetDayLabel = useMemo(() => {
    if (state?.kind !== "create") return null;
    const trip = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
    const day = trip?.days.find((d) => d.id === state.dayId);
    return day ? `Day ${day.order + 1}` : "Day";
  }, [state, qc, tripId]);

  const isEdit = state?.kind === "edit";
  const showForm = isEdit || showManual;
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

  // 검색 결과 탭 → details 가져와서 즉시 추가. 시트는 유지하여 연속 추가 가능.
  async function quickAdd(p: AutocompletePrediction) {
    if (state?.kind !== "create" || addingId) return;
    setAddingId(p.placeId);
    setErrorText(null);
    try {
      const details = await places.getDetails(p.placeId);
      if (!details) {
        setAddingId(null);
        return;
      }
      const inferredName = details.name || p.mainText;
      const created = await createMut.mutateAsync({
        name: inferredName,
        address: details.address ?? p.secondaryText ?? null,
        lat: details.lat ?? null,
        lng: details.lng ?? null,
        category: inferCategory(details.types),
        link: null,
        notes: null,
        googlePlaceId: details.placeId,
      });
      const trip = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (trip) {
        const layout = buildLayoutWithAppendedPlace(
          trip,
          state.dayId,
          created.id,
        );
        await layoutMut.mutateAsync(layout);
      }
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) });
      // 다음 검색 가능하게 query/predictions 비우기. 시트는 유지.
      setQuery("");
      places.clear();
    } catch (e) {
      setErrorText(
        e instanceof ApiError
          ? e.message
          : "네트워크 오류 — 잠시 후 다시 시도해줘.",
      );
    } finally {
      setAddingId(null);
    }
  }

  return (
    <AppBottomSheet visible={!!state} onClose={onClose}>
      <View>
        <Title>
          {isEdit ? "장소 편집" : `${targetDayLabel ?? "Day"} 에 장소 추가`}
        </Title>
        {!isEdit && !showManual && (
          <Meta style={{ marginTop: 4 }}>검색 결과를 탭하면 즉시 추가됨</Meta>
        )}
      </View>

      {/* 검색 (create 모드 + 수동 입력 아닐 때만) */}
      {!isEdit && !showManual && (
        <View>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder="장소·주소 검색…"
            autoFocus
            autoCapitalize="none"
            returnKeyType="search"
          />
          {places.error && (
            <Meta style={{ color: colors.danger, marginTop: 6 }}>
              {places.error}
            </Meta>
          )}
          {places.loading &&
            query.length > 0 &&
            places.predictions.length === 0 && (
              <Meta style={{ marginTop: 6 }}>검색 중…</Meta>
            )}
          {/* 검색 결과 0 — 명확한 'no results' 카드 + 직접 입력 CTA. */}
          {!places.loading &&
            !places.error &&
            query.trim().length > 0 &&
            places.predictions.length === 0 && (
              <Pressable
                onPress={() => setShowManual(true)}
                accessibilityRole="button"
                accessibilityLabel="직접 입력하기"
                style={({ pressed }) => [
                  {
                    marginTop: 8,
                    borderRadius: radii.md,
                    borderWidth: 1,
                    borderColor: colors.line,
                    backgroundColor: colors.surface,
                    paddingHorizontal: 14,
                    paddingVertical: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Body
                    numberOfLines={1}
                    style={{ fontWeight: "600", fontSize: 13 }}
                  >
                    "{query.trim()}" 결과 없음
                  </Body>
                  <BodyS
                    numberOfLines={1}
                    style={{
                      color: colors.text3,
                      fontSize: 11,
                      marginTop: 2,
                    }}
                  >
                    직접 입력으로 추가
                  </BodyS>
                </View>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: radii.pill,
                    backgroundColor: colors.elevated,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Edit3
                    size={14}
                    color={colors.cyan}
                    strokeWidth={strokeWidths.sm}
                  />
                </View>
              </Pressable>
            )}
          {places.predictions.length > 0 && (
            <View
              style={{
                marginTop: 8,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.surface,
                overflow: "hidden",
              }}
            >
              {places.predictions.map((p, idx) => {
                const isAdding = addingId === p.placeId;
                const anyAdding = addingId !== null;
                return (
                  <Pressable
                    key={p.placeId}
                    onPress={() => quickAdd(p)}
                    disabled={anyAdding}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.mainText} 추가하기`}
                    accessibilityHint={p.secondaryText}
                    accessibilityState={{ disabled: anyAdding, busy: isAdding }}
                    style={({ pressed }) => [
                      pressed && { opacity: 0.85 },
                      anyAdding && !isAdding && { opacity: 0.5 },
                    ]}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        paddingHorizontal: 12,
                        paddingVertical: 12,
                        minHeight: 56,
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderColor: colors.line,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Body
                          numberOfLines={1}
                          style={{ fontWeight: "500", fontSize: 13 }}
                        >
                          {p.mainText}
                        </Body>
                        <BodyS
                          numberOfLines={1}
                          style={{
                            color: colors.text3,
                            fontSize: 11,
                            marginTop: 2,
                          }}
                        >
                          {p.secondaryText}
                        </BodyS>
                      </View>
                      <View
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          backgroundColor: colors.elevated,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {isAdding ? (
                          <ActivityIndicator size="small" color={colors.cyan} />
                        ) : (
                          <Plus
                            size={16}
                            color={colors.cyan}
                            strokeWidth={strokeWidths.sm}
                          />
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
          <Pressable
            onPress={() => setShowManual(true)}
            accessibilityRole="button"
            accessibilityLabel="직접 입력하기"
            hitSlop={8}
            style={({ pressed }) => [pressed && { opacity: 0.7 }]}
          >
            <View
              style={{
                marginTop: 12,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingVertical: 6,
              }}
            >
              <Edit3
                size={14}
                color={colors.text3}
                strokeWidth={strokeWidths.sm}
              />
              <BodyS style={{ color: colors.text3 }}>직접 입력하기</BodyS>
            </View>
          </Pressable>
        </View>
      )}

      {/* 수동 입력 form (편집 모드 또는 "직접 입력" 클릭 시) */}
      {showForm && (
        <>
          <View>
            <Label>이름</Label>
            <Input
              value={name}
              onChangeText={setName}
              placeholder="예) 이노다 커피"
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
              {CATEGORY_OPTIONS.map((c) => {
                const active = category === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    accessibilityRole="radio"
                    accessibilityLabel={c.label}
                    accessibilityState={{ selected: active }}
                    hitSlop={6}
                    style={({ pressed }) => [
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        paddingHorizontal: 12,
                        height: 32,
                        borderRadius: radii.pill,
                        borderWidth: 1,
                        borderColor: active ? colors.text2 : colors.line,
                        backgroundColor: active
                          ? colors.elevated
                          : "transparent",
                      },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: radii.pill,
                        backgroundColor: c.dot,
                      }}
                    />
                    <BodyS
                      style={{
                        color: active ? colors.text : colors.text3,
                        fontWeight: "600",
                        fontSize: 12,
                      }}
                    >
                      {c.label}
                    </BodyS>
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
            <Textarea
              value={notes}
              onChangeText={setNotes}
              rows={3}
            />
          </View>
        </>
      )}

      {errorText && (
        <BodyS style={{ color: colors.danger }}>{errorText}</BodyS>
      )}

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button variant="tonal" onPress={onClose} disabled={pending}>
          {showForm ? "취소" : "닫기"}
        </Button>
        {showForm && (
          <Button
            full
            loading={pending}
            disabled={!canSubmit}
            onPress={submit}
            className="flex-1"
          >
            {isEdit ? "저장" : "추가"}
          </Button>
        )}
      </View>
    </AppBottomSheet>
  );
}
