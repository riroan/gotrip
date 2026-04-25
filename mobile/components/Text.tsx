import { Text as RNText } from "react-native";
import type { TextProps, TextStyle, StyleProp } from "react-native";
import { text as textStyles } from "@/lib/theme";

// 텍스트 프리셋 — 같은 스타일 패턴이 N번 반복되는 걸 줄임.
// `style` 로 추가 override 가능 (color, marginTop 등).
type Preset = keyof typeof textStyles;

type Props = TextProps & {
  preset: Preset;
  style?: StyleProp<TextStyle>;
};

export function Text({ preset, style, ...rest }: Props) {
  return <RNText style={[textStyles[preset] as TextStyle, style]} {...rest} />;
}

// 자주 쓰는 alias — 호출부 짧게.
export function Display(props: Omit<Props, "preset">) {
  return <Text preset="display" {...props} />;
}
export function Heading(props: Omit<Props, "preset">) {
  return <Text preset="heading" {...props} />;
}
export function Title(props: Omit<Props, "preset">) {
  return <Text preset="title" {...props} />;
}
export function Body(props: Omit<Props, "preset">) {
  return <Text preset="body" {...props} />;
}
export function BodyS(props: Omit<Props, "preset">) {
  return <Text preset="bodyS" {...props} />;
}
export function Meta(props: Omit<Props, "preset">) {
  return <Text preset="meta" {...props} />;
}
// 11/10px 메타 — 인라인 fontSize override 정리용.
export function MetaSm(props: Omit<Props, "preset">) {
  return <Text preset="metaSm" {...props} />;
}
export function MetaXs(props: Omit<Props, "preset">) {
  return <Text preset="metaXs" {...props} />;
}
// mono uppercase eyebrow — DAY/STEP/N PLACES 같은 라벨.
export function Eyebrow(props: Omit<Props, "preset">) {
  return <Text preset="eyebrow" {...props} />;
}
export function EyebrowSm(props: Omit<Props, "preset">) {
  return <Text preset="eyebrowSm" {...props} />;
}
export function MonoMeta(props: Omit<Props, "preset">) {
  return <Text preset="monoMeta" {...props} />;
}
