import {
  View,
  Text,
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
import { useCreateTrip, type CreateTripInput } from "@/lib/trips";
import { ApiError } from "@/lib/api";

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

const weekday = ["일", "월", "화", "수", "목", "금", "토"];

function fmtYmd(d: Date): string {
  // YYYY-MM-DD (현지 시간 기준 — UTC 변환은 서버에서 자정으로 해석)
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fmtPretty(d: Date | null): string {
  if (!d) return "—";
  return `${d.getMonth() + 1}.${d.getDate()} ${weekday[d.getDay()]}`;
}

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
    !!startDate &&
    !!endDate &&
    startDate.getTime() <= endDate.getTime();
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
      style={{ flex: 1, backgroundColor: "#0a111e" }}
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
          <ChevronLeft size={22} color="#8a93a8" strokeWidth={1.75} />
        </IconButton>
        <Text
          style={{
            flex: 1,
            textAlign: "center",
            color: "#8a93a8",
            fontFamily: "GeistMono",
            fontWeight: "700",
            fontSize: 11,
            letterSpacing: 1.5,
            textTransform: "uppercase",
          }}
        >
          STEP {step + 1} / {STEPS.length}
        </Text>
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
              backgroundColor: i <= step ? "#5eebdb" : "#1f2a41",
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
        {step === 0 && (
          <View style={{ gap: 16 }}>
            <Text
              style={{
                color: "#f4f6fa",
                fontFamily: "Geist",
                fontWeight: "700",
                fontSize: 26,
                letterSpacing: -0.6,
                lineHeight: 30,
              }}
            >
              어디로 가?
            </Text>
            <Text
              style={{
                color: "#8a93a8",
                fontFamily: "Geist",
                fontSize: 13,
                lineHeight: 18,
                marginTop: -8,
              }}
            >
              여행 이름은 나중에 바꿀 수 있어.
            </Text>
            <View style={{ marginTop: 8 }}>
              <Label>제목</Label>
              <Input
                value={title}
                onChangeText={setTitle}
                maxLength={100}
                autoFocus
                placeholder="예) 교토 3박 4일"
                returnKeyType="next"
              />
            </View>
          </View>
        )}

        {step === 1 && (
          <View style={{ gap: 16 }}>
            <Text
              style={{
                color: "#f4f6fa",
                fontFamily: "Geist",
                fontWeight: "700",
                fontSize: 26,
                letterSpacing: -0.6,
                lineHeight: 30,
              }}
            >
              언제?
            </Text>
            <Text
              style={{
                color: "#8a93a8",
                fontFamily: "Geist",
                fontSize: 13,
                lineHeight: 18,
                marginTop: -8,
              }}
            >
              시작일과 종료일을 골라.
            </Text>
            <View style={{ gap: 12, marginTop: 8 }}>
              <DateRow
                label="시작"
                value={startDate}
                onChange={(d) => {
                  setStartDate(d);
                  if (endDate && d > endDate) setEndDate(d);
                }}
              />
              <DateRow
                label="종료"
                value={endDate}
                minimumDate={startDate ?? undefined}
                onChange={setEndDate}
              />
              {!!startDate && !!endDate && datesValid && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 14,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: "#121a2b",
                    borderWidth: 1,
                    borderColor: "#1f2a41",
                  }}
                >
                  <Text
                    style={{
                      color: "#5eebdb",
                      fontFamily: "Geist",
                      fontWeight: "700",
                      fontSize: 13,
                    }}
                  >
                    {Math.max(
                      0,
                      Math.round(
                        (endDate.getTime() - startDate.getTime()) /
                          86400000,
                      ),
                    )}
                    박{" "}
                    {Math.max(
                      1,
                      Math.round(
                        (endDate.getTime() - startDate.getTime()) /
                          86400000,
                      ) + 1,
                    )}
                    일
                  </Text>
                  <Text
                    style={{
                      color: "#8a93a8",
                      fontFamily: "GeistMono",
                      fontSize: 11,
                      letterSpacing: 1.5,
                      textTransform: "uppercase",
                    }}
                  >
                    Day 1 – Day{" "}
                    {Math.round(
                      (endDate.getTime() - startDate.getTime()) /
                        86400000,
                    ) + 1}
                  </Text>
                </View>
              )}
              {!!startDate && !!endDate && !datesValid && (
                <Text
                  style={{
                    color: "#ff7a99",
                    fontFamily: "Geist",
                    fontSize: 12,
                  }}
                >
                  종료일이 시작일보다 빠를 수 없어
                </Text>
              )}
            </View>
          </View>
        )}

        {step === 2 && (
          <View style={{ gap: 16 }}>
            <Text
              style={{
                color: "#f4f6fa",
                fontFamily: "Geist",
                fontWeight: "700",
                fontSize: 26,
                letterSpacing: -0.6,
                lineHeight: 30,
              }}
            >
              색을 골라.
            </Text>
            <Text
              style={{
                color: "#8a93a8",
                fontFamily: "Geist",
                fontSize: 13,
                lineHeight: 18,
                marginTop: -8,
              }}
            >
              여행 카드 좌측 인디케이터에 쓰여.
            </Text>
            <View
              style={{
                flexDirection: "row",
                gap: 12,
                flexWrap: "wrap",
                marginTop: 8,
              }}
            >
              {COLOR_PRESETS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCoverColor(c)}
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 12,
                    backgroundColor: c,
                    borderWidth: coverColor === c ? 3 : 0,
                    borderColor: "#f4f6fa",
                  }}
                />
              ))}
            </View>
            {/* 요약 카드 */}
            <View
              style={{
                marginTop: 24,
                flexDirection: "row",
                gap: 14,
                padding: 16,
                borderRadius: 16,
                backgroundColor: "#121a2b",
                borderWidth: 1,
                borderColor: "#1f2a41",
              }}
            >
              <View
                style={{
                  width: 4,
                  alignSelf: "stretch",
                  borderRadius: 9999,
                  backgroundColor: coverColor,
                }}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: "#f4f6fa",
                    fontFamily: "Geist",
                    fontWeight: "700",
                    fontSize: 17,
                    letterSpacing: -0.2,
                  }}
                  numberOfLines={1}
                >
                  {title.trim() || "(이름 없음)"}
                </Text>
                <Text
                  style={{
                    marginTop: 6,
                    color: "#8a93a8",
                    fontFamily: "GeistMono",
                    fontSize: 12,
                  }}
                >
                  {fmtPretty(startDate)} → {fmtPretty(endDate)}
                </Text>
              </View>
            </View>
          </View>
        )}

        {errorText && (
          <Text
            style={{
              color: "#ff7a99",
              fontFamily: "Geist",
              fontSize: 13,
              marginTop: 12,
            }}
          >
            {errorText}
          </Text>
        )}
      </ScrollView>

      {/* 하단 sticky — 이전 / 다음 (또는 만들기) */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: insets.bottom + 12,
          borderTopWidth: 1,
          borderColor: "#1f2a41",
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
          borderRadius: 12,
          backgroundColor: "#121a2b",
          borderWidth: 1,
          borderColor: "#1f2a41",
          paddingHorizontal: 14,
          justifyContent: "space-between",
        }}
      >
        <Text
          style={{
            color: value ? "#f4f6fa" : "#525c73",
            fontFamily: "Geist",
            fontSize: 15,
          }}
        >
          {value ? fmtPretty(value) : "날짜 선택"}
        </Text>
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
