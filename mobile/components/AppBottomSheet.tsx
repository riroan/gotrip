import { forwardRef } from "react";
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import type { BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import type { ComponentProps, ReactNode } from "react";
import { colors } from "@/lib/theme";

// 공통 BottomSheet — backdrop / background / handle / scroll 설정 일원화.
// 자식은 BottomSheetScrollView 안으로. 시트마다 같은 backdrop 코드 중복 제거.

type Props = {
  children: ReactNode;
  onDismiss: () => void;
} & Partial<ComponentProps<typeof BottomSheetModal>>;

export const AppBottomSheet = forwardRef<BottomSheetModal, Props>(
  function AppBottomSheet({ children, onDismiss, ...rest }, ref) {
    return (
      <BottomSheetModal
        ref={ref}
        onDismiss={onDismiss}
        enableDynamicSizing
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        backgroundStyle={{ backgroundColor: colors.overlay }}
        handleIndicatorStyle={{ backgroundColor: colors.line2 }}
        backdropComponent={(props: BottomSheetBackdropProps) => (
          <BottomSheetBackdrop
            {...props}
            disappearsOnIndex={-1}
            appearsOnIndex={0}
            opacity={0.6}
            pressBehavior="close"
          />
        )}
        {...rest}
      >
        <BottomSheetScrollView
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 8,
            paddingBottom: 32,
            gap: 18,
          }}
        >
          {children}
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);
