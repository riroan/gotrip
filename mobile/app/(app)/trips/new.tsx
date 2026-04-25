import {
  View,
  ScrollView,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useState } from "react";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { IconButton } from "@/components/IconButton";
import { Button } from "@/components/Button";
import { Input, Label } from "@/components/Input";
import { Display, Title, BodyS, Eyebrow, MonoMeta } from "@/components/Text";
import { useCreateTrip, type CreateTripInput } from "@/lib/trips";
import { ApiError } from "@/lib/api";
import { colors, radii } from "@/lib/theme";
import { fmtMdLocal, fmtYmd } from "@/lib/format";

// 3-step 신규 여행 마법사 — 웹 app/(app)/trips/new/new-trip-form.tsx 의 RN 포트.
// step 0: 제목, step 1: 기간 (시작·종료 + 시간대), step 2: 색 + 요약 카드.

const STEPS = ["제목", "기간", "색"] as const;

const COLOR_PRESETS = [
  "#5EEBDB",
  "#A78BFA",
  "#F5B041",
  "#FF7A99",
  "#6DD39B",
  "#7BA9D4",
];

export default function NewTrip() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const createMut = useCreateTrip();

  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [timezone] = useState("Asia/Seoul"); // v1: 고정. 추후 picker 추가.
  const [coverColor, setCoverColor] = useState(COLOR_PRESETS[0]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const datesValid =
    !!startDate && !!endDate && startDate.getTime() <= endDate.getTime();
  const canProceed =
    step === 0
      ? title.trim().length > 0
      : step === 1
        ? datesValid
        : true;

  const goPrev = () => {
    if (step === 0) router.back();
    else setStep((s) => Math.max(0, s - 1));
  };
  const goNext = () => {
    if (!canProceed) return;
    setStep((s) => Math.min(2, s + 1));
  };
  const submit = async () => {
    if (!datesValid || !startDate || !endDate || !title.trim()) return;
    setErrorText(null);
    const payload: CreateTripInput = {
      title: title.trim(),
      startDate: fmtYmd(startDate),
      endDate: fmtYmd(endDate),
      timezone,
      coverColor,
    };
    try {
      const trip = await createMut.mutateAsync(payload);
      router.replace(`/(app)/trips/${trip.id}`);
    } catch (e) {
      setErrorText(
        e instanceof ApiError
          ? e.message
          : "네트워크 오류 — 잠시 후 다시 시도해줘.",
      );
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: colors.app }}
    >
      {/* 헤더 — 뒤로 / 이전 + STEP n/3 */}
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 12,
          paddingBottom: 8,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <IconButton label="뒤로" onPress={goPrev}>
          <ChevronLeft size={22} color={colors.text3} strokeWidth={1.75} />
        </IconButton>
        <Eyebrow style={{ flex: 1, textAlign: "center" }}>
          STEP {step + 1} / {STEPS.length}
        </Eyebrow>
        <View style={{ width: 40 }} />
      </View>

      {/* 진행 bar — 3 segment */}
      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: 20,
          flexDirection: "row",
          gap: 4,
          height: 7,
        }}
      >
        {STEPS.map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 3,
              borderRadius: 2,
              backgroundColor: i <= step ? colors.cyan : colors.line,
            }}
          />
        ))}
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 24,
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {step === 0 && <TitleStep title={title} onChangeTitle={setTitle} />}
        {step === 1 && (
          <DateStep
            startDate={startDate}
            endDate={endDate}
            datesValid={datesValid}
            onChangeStart={(d) => {
              setStartDate(d);
              if (endDate && d > endDate) setEndDate(d);
            }}
            onChangeEnd={setEndDate}
          />
        )}
        {step === 2 && (
          <ColorStep
            title={title}
            startDate={startDate}
            endDate={endDate}
            coverColor={coverColor}
            onChangeColor={setCoverColor}
          />
        )}

        {errorText && (
          <BodyS style={{ color: colors.danger, marginTop: 12 }}>
            {errorText}
          </BodyS>
        )}
      </ScrollView>

      {/* 하단 sticky — 이전 / 다음 (또는 만들기) */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: insets.bottom + 12,
          borderTopWidth: 1,
          borderColor: colors.line,
          flexDirection: "row",
          gap: 8,
        }}
      >
        <Button variant="tonal" size="lg" onPress={goPrev}>
          {step === 0 ? "취소" : "이전"}
        </Button>
        {step < 2 ? (
          <Button
            size="lg"
            full
            disabled={!canProceed}
            onPress={goNext}
            className="flex-1"
          >
            다음
          </Button>
        ) : (
          <Button
            size="lg"
            full
            loading={createMut.isPending}
            disabled={createMut.isPending}
            onPress={submit}
            className="flex-1"
          >
            여행 만들기
          </Button>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function TitleStep({
  title,
  onChangeTitle,
}: {
  title: string;
  onChangeTitle: (s: string) => void;
}) {
  return (
    <View style={{ gap: 16 }}>
      <Display>어디로 가?</Display>
      <BodyS style={{ color: colors.text3, marginTop: -8 }}>
        여행 이름은 나중에 바꿀 수 있어.
      </BodyS>
      <View style={{ marginTop: 8 }}>
        <Label>제목</Label>
        <Input
          value={title}
          onChangeText={onChangeTitle}
          maxLength={100}
          autoFocus
          placeholder="예) 교토 3박 4일"
          returnKeyType="next"
        />
      </View>
    </View>
  );
}

function DateStep({
  startDate,
  endDate,
  datesValid,
  onChangeStart,
  onChangeEnd,
}: {
  startDate: Date | null;
  endDate: Date | null;
  datesValid: boolean;
  onChangeStart: (d: Date) => void;
  onChangeEnd: (d: Date) => void;
}) {
  const nights =
    startDate && endDate
      ? Math.max(
          0,
          Math.round(
            (endDate.getTime() - startDate.getTime()) / 86_400_000,
          ),
        )
      : 0;
  const days = nights + 1;

  return (
    <View style={{ gap: 16 }}>
      <Display>언제?</Display>
      <BodyS style={{ color: colors.text3, marginTop: -8 }}>
        시작일과 종료일을 골라.
      </BodyS>
      <View style={{ gap: 12, marginTop: 8 }}>
        <DateRow label="시작" value={startDate} onChange={onChangeStart} />
        <DateRow
          label="종료"
          value={endDate}
          minimumDate={startDate ?? undefined}
          onChange={onChangeEnd}
        />
        {!!startDate && !!endDate && datesValid && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 14,
              height: 44,
              borderRadius: radii.md,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
            }}
          >
            <BodyS style={{ color: colors.cyan, fontWeight: "700" }}>
              {nights}박 {days}일
            </BodyS>
            <Eyebrow>
              Day 1 – Day {days}
            </Eyebrow>
          </View>
        )}
        {!!startDate && !!endDate && !datesValid && (
          <BodyS style={{ color: colors.danger, fontSize: 12 }}>
            종료일이 시작일보다 빠를 수 없어
          </BodyS>
        )}
      </View>
    </View>
  );
}

function ColorStep({
  title,
  startDate,
  endDate,
  coverColor,
  onChangeColor,
}: {
  title: string;
  startDate: Date | null;
  endDate: Date | null;
  coverColor: string;
  onChangeColor: (c: string) => void;
}) {
  return (
    <View style={{ gap: 16 }}>
      <Display>색을 골라.</Display>
      <BodyS style={{ color: colors.text3, marginTop: -8 }}>
        여행 카드 좌측 인디케이터에 쓰여.
      </BodyS>
      <View
        style={{
          flexDirection: "row",
          gap: 12,
          flexWrap: "wrap",
          marginTop: 8,
        }}
      >
        {COLOR_PRESETS.map((c) => {
          const active = coverColor === c;
          // outer ring 영역 항상 동일 (3px) — active 시에만 가시화. 사이즈 점프 방지.
          return (
            <Pressable
              key={c}
              onPress={() => onChangeColor(c)}
              style={{
                width: 54,
                height: 54,
                borderRadius: radii.md + 3,
                padding: 3,
                backgroundColor: active ? colors.text : "transparent",
              }}
            >
              <View
                style={{
                  flex: 1,
                  borderRadius: radii.md,
                  backgroundColor: c,
                }}
              />
            </Pressable>
          );
        })}
      </View>
      {/* 요약 카드 */}
      <View
        style={{
          marginTop: 24,
          flexDirection: "row",
          gap: 14,
          padding: 16,
          borderRadius: radii.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        <View
          style={{
            width: 4,
            alignSelf: "stretch",
            borderRadius: radii.pill,
            backgroundColor: coverColor,
          }}
        />
        <View style={{ flex: 1 }}>
          <Title numberOfLines={1}>{title.trim() || "(이름 없음)"}</Title>
          <MonoMeta style={{ marginTop: 6 }}>
            {fmtMdLocal(startDate)} → {fmtMdLocal(endDate)}
          </MonoMeta>
        </View>
      </View>
    </View>
  );
}

// 날짜 행 — 라벨 + iOS compact picker (탭하면 popover).
function DateRow({
  label,
  value,
  onChange,
  minimumDate,
}: {
  label: string;
  value: Date | null;
  onChange: (d: Date) => void;
  minimumDate?: Date;
}) {
  return (
    <View>
      <Label>{label}</Label>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          height: 48,
          borderRadius: radii.md,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
          paddingHorizontal: 14,
          justifyContent: "space-between",
        }}
      >
        <BodyS style={{ color: value ? colors.text : colors.text4 }}>
          {value ? fmtMdLocal(value) : "날짜 선택"}
        </BodyS>
        <DateTimePicker
          value={value ?? new Date()}
          mode="date"
          display="compact"
          minimumDate={minimumDate}
          onChange={(_e, d) => d && onChange(d)}
          themeVariant="dark"
        />
      </View>
    </View>
  );
}
