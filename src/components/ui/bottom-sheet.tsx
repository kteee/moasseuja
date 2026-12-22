import { type ReactNode, useEffect } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * 화면 아래에서 미끄러져 올라오는 시트. 바깥이나 뒤로가기를 누르면 내려가며 닫힌다.
 * children 에 넘겨주는 close() 를 부르면 내려가는 움직임이 끝난 뒤 onClose 가 불린다.
 * 열 때는 부모가 `{open && <BottomSheet …/>}` 처럼 붙이면 된다.
 */
export function BottomSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // 0 이면 다 올라온 상태, 1 이면 화면 밖(아래)
  const hidden = useSharedValue(1);

  useEffect(() => {
    hidden.set(withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [hidden]);

  const close = () => {
    hidden.set(
      withTiming(1, { duration: 180, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) scheduleOnRN(onClose);
      }),
    );
  };

  const dimStyle = useAnimatedStyle(() => ({ opacity: (1 - hidden.get()) * 0.4 }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hidden.get() * height }],
  }));

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dimStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="닫기" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: theme.surface, paddingBottom: insets.bottom + 16 },
          sheetStyle,
        ]}>
        <View style={[styles.handle, { backgroundColor: theme.backgroundSelected }]} />
        <ThemedText style={styles.title}>{title}</ThemedText>
        {children(close)}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: {
    backgroundColor: '#000',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 17,
    paddingTop: 10,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    gap: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  title: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: 600,
  },
});
