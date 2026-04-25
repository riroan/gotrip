import { useEffect, useState } from "react";
import { View } from "react-native";
import { Input, Label } from "@/components/Input";
import { Button } from "@/components/Button";
import { AppBottomSheet } from "@/components/AppBottomSheet";
import { Title } from "@/components/Text";
import {
  useCreateChecklist,
  useUpdateChecklist,
  useDeleteChecklist,
  type ChecklistItem,
} from "@/lib/trips";

export type ChecklistSheetState =
  | { kind: "create" }
  | { kind: "edit"; item: ChecklistItem };

export function ChecklistSheet({
  tripId,
  state,
  onClose,
}: {
  tripId: number;
  state: ChecklistSheetState | null;
  onClose: () => void;
}) {
  const createMut = useCreateChecklist(tripId);
  const updateMut = useUpdateChecklist(tripId);
  const deleteMut = useDeleteChecklist(tripId);

  const [text, setText] = useState("");

  useEffect(() => {
    if (!state) return;
    setText(state.kind === "create" ? "" : state.item.text);
  }, [state]);

  const isEdit = state?.kind === "edit";
  const pending = createMut.isPending || updateMut.isPending;

  const onSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (state?.kind === "create") {
      await createMut.mutateAsync({ text: trimmed });
    } else if (state?.kind === "edit") {
      await updateMut.mutateAsync({ id: state.item.id, text: trimmed });
    }
    onClose();
  };

  const onDelete = async () => {
    if (state?.kind !== "edit") return;
    await deleteMut.mutateAsync(state.item.id);
    onClose();
  };

  return (
    <AppBottomSheet visible={state != null} onClose={onClose}>
      <Title>{isEdit ? "체크리스트 편집" : "새 체크리스트"}</Title>

      <View>
        <Label>할 일</Label>
        <Input
          value={text}
          onChangeText={setText}
          placeholder="여권, 환전, 충전기..."
          autoFocus
          maxLength={200}
          returnKeyType="done"
          onSubmitEditing={onSubmit}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        {isEdit && (
          <Button variant="danger" onPress={onDelete} loading={deleteMut.isPending}>
            삭제
          </Button>
        )}
        <View style={{ flex: 1 }} />
        <Button variant="ghost" onPress={onClose}>
          취소
        </Button>
        <Button onPress={onSubmit} loading={pending} disabled={!text.trim()}>
          {isEdit ? "저장" : "추가"}
        </Button>
      </View>
    </AppBottomSheet>
  );
}
