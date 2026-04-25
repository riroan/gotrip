import { useEffect, useState } from "react";
import { View, Pressable, Modal } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Plane, Hotel, Train, X } from "lucide-react-native";
import { Input, Label, Textarea } from "@/components/Input";
import { Button } from "@/components/Button";
import { AppBottomSheet } from "@/components/AppBottomSheet";
import { Title, BodyS, MonoMeta } from "@/components/Text";
import {
  useCreateBooking,
  useUpdateBooking,
  useDeleteBooking,
  type Booking,
  type BookingKind,
} from "@/lib/trips";
import { colors, radii, withAlpha } from "@/lib/theme";

const KIND_OPTIONS: ReadonlyArray<{
  key: BookingKind;
  label: string;
  Icon: typeof Plane;
}> = [
  { key: "flight", label: "항공편", Icon: Plane },
  { key: "stay", label: "숙소", Icon: Hotel },
  { key: "transport", label: "교통", Icon: Train },
];

export type BookingSheetState =
  | { kind: "create" }
  | { kind: "edit"; item: Booking };

// 기본 startAt: 오늘 12:00.
function defaultStart(): Date {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${m}.${day} ${h}:${min}`;
}

export function BookingSheet({
  tripId,
  state,
  onClose,
}: {
  tripId: number;
  state: BookingSheetState | null;
  onClose: () => void;
}) {
  const createMut = useCreateBooking(tripId);
  const updateMut = useUpdateBooking(tripId);
  const deleteMut = useDeleteBooking(tripId);

  const [kind, setKind] = useState<BookingKind>("flight");
  const [title, setTitle] = useState("");
  const [startAt, setStartAt] = useState<Date>(defaultStart());
  const [endAt, setEndAt] = useState<Date | null>(null);
  const [location, setLocation] = useState("");
  const [code, setCode] = useState("");
  const [notes, setNotes] = useState("");
  const [picker, setPicker] = useState<"start" | "end" | null>(null);

  useEffect(() => {
    if (!state) return;
    if (state.kind === "create") {
      setKind("flight");
      setTitle("");
      setStartAt(defaultStart());
      setEndAt(null);
      setLocation("");
      setCode("");
      setNotes("");
    } else {
      const b = state.item;
      setKind((b.kind as BookingKind) ?? "flight");
      setTitle(b.title);
      setStartAt(new Date(b.startAt));
      setEndAt(b.endAt ? new Date(b.endAt) : null);
      setLocation(b.location ?? "");
      setCode(b.code ?? "");
      setNotes(b.notes ?? "");
    }
  }, [state]);

  const isEdit = state?.kind === "edit";
  const pending = createMut.isPending || updateMut.isPending;

  const onSubmit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    if (endAt && endAt < startAt) return; // 클라이언트 가드

    const payload = {
      kind,
      title: trimmedTitle,
      startAt: startAt.toISOString(),
      endAt: endAt ? endAt.toISOString() : null,
      location: location.trim() || null,
      code: code.trim() || null,
      notes: notes.trim() || null,
    };
    if (state?.kind === "create") {
      await createMut.mutateAsync(payload);
    } else if (state?.kind === "edit") {
      await updateMut.mutateAsync({ id: state.item.id, ...payload });
    }
    onClose();
  };

  const onDelete = async () => {
    if (state?.kind !== "edit") return;
    await deleteMut.mutateAsync(state.item.id);
    onClose();
  };

  const pickerValue = picker === "end" ? (endAt ?? startAt) : startAt;
  const endInvalid = !!endAt && endAt < startAt;

  return (
    <AppBottomSheet visible={state != null} onClose={onClose}>
      <Title>{isEdit ? "예약 편집" : "새 예약"}</Title>

      {/* 종류 선택 */}
      <View>
        <Label>종류</Label>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {KIND_OPTIONS.map(({ key, label, Icon }) => {
            const active = kind === key;
            return (
              <Pressable
                key={key}
                onPress={() => setKind(key)}
                style={({ pressed }) => ({
                  flex: 1,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 10,
                    borderRadius: radii.md,
                    borderWidth: active ? 1.5 : 1,
                    borderColor: active ? colors.cyan : colors.line2,
                    backgroundColor: active
                      ? withAlpha(colors.cyan, 0.18)
                      : "transparent",
                  }}
                >
                  <Icon
                    size={16}
                    color={active ? colors.cyan : colors.text3}
                  />
                  <BodyS style={{ color: active ? colors.cyan : colors.text3 }}>
                    {label}
                  </BodyS>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View>
        <Label>제목</Label>
        <Input
          value={title}
          onChangeText={setTitle}
          placeholder={
            kind === "flight"
              ? "ICN → NRT"
              : kind === "stay"
                ? "신주쿠 호텔"
                : "공항철도"
          }
          autoFocus={!isEdit}
          maxLength={200}
        />
      </View>

      {/* 시간 행 — 시작 + 종료. 종료는 옵션. */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Label>시작</Label>
          <Pressable
            onPress={() => setPicker("start")}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <View
              style={{
                height: 48,
                paddingHorizontal: 12,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.surface,
                justifyContent: "center",
              }}
            >
              <MonoMeta style={{ color: colors.text }}>
                {fmtDateTime(startAt.toISOString())}
              </MonoMeta>
            </View>
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>
          <Label optional>종료</Label>
          <Pressable
            onPress={() => {
              if (!endAt) setEndAt(new Date(startAt.getTime() + 60 * 60 * 1000));
              setPicker("end");
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <View
              style={{
                height: 48,
                paddingHorizontal: 12,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: endInvalid ? colors.danger : colors.line,
                backgroundColor: colors.surface,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <MonoMeta
                style={{ color: endAt ? colors.text : colors.text3 }}
              >
                {endAt ? fmtDateTime(endAt.toISOString()) : "—"}
              </MonoMeta>
              {endAt && (
                <Pressable
                  hitSlop={8}
                  onPress={() => setEndAt(null)}
                  accessibilityLabel="종료 시간 지우기"
                >
                  <X size={14} color={colors.text3} />
                </Pressable>
              )}
            </View>
          </Pressable>
        </View>
      </View>
      {endInvalid && (
        <BodyS style={{ color: colors.danger }}>
          종료 시간이 시작보다 빠를 수 없어
        </BodyS>
      )}

      <View>
        <Label optional>장소</Label>
        <Input
          value={location}
          onChangeText={setLocation}
          placeholder={
            kind === "flight"
              ? "터미널 1"
              : kind === "stay"
                ? "주소 또는 지역"
                : "정류장"
          }
          maxLength={300}
        />
      </View>

      <View>
        <Label optional>{kind === "flight" ? "편명" : "예약 코드"}</Label>
        <Input
          value={code}
          onChangeText={setCode}
          placeholder={kind === "flight" ? "OZ102" : "ABC1234"}
          maxLength={60}
          autoCapitalize="characters"
        />
      </View>

      <View>
        <Label optional>메모</Label>
        <Textarea
          value={notes}
          onChangeText={setNotes}
          placeholder="좌석, 체크인, 기타..."
          rows={2}
          maxLength={2000}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        {isEdit && (
          <Button
            variant="danger"
            onPress={onDelete}
            loading={deleteMut.isPending}
          >
            삭제
          </Button>
        )}
        <View style={{ flex: 1 }} />
        <Button variant="ghost" onPress={onClose}>
          취소
        </Button>
        <Button
          onPress={onSubmit}
          loading={pending}
          disabled={!title.trim() || endInvalid}
        >
          {isEdit ? "저장" : "추가"}
        </Button>
      </View>

      {/* native datetime picker — bottom sheet. iOS spinner. */}
      <Modal
        visible={picker !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPicker(null)}
      >
        <Pressable
          onPress={() => setPicker(null)}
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
              <Title>{picker === "end" ? "종료" : "시작"}</Title>
              <Pressable
                onPress={() => setPicker(null)}
                hitSlop={8}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <BodyS style={{ color: colors.cyan, fontWeight: "600" }}>
                  완료
                </BodyS>
              </Pressable>
            </View>
            <DateTimePicker
              value={pickerValue}
              mode="datetime"
              display="spinner"
              onChange={(_e, d) => {
                if (!d) return;
                if (picker === "end") setEndAt(d);
                else setStartAt(d);
              }}
              themeVariant="dark"
              textColor={colors.text}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </AppBottomSheet>
  );
}
