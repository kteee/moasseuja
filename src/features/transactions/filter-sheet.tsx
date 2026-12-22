import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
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
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/use-theme';

type Option<T> = { value: T; label: string };

/** 한 묶음의 필터 (예: 종류, 등록자). 칩 중 하나를 고른다. */
export type FilterGroup<T extends string | null = string | null> = {
  title: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
};

/**
 * 필터 아이콘 버튼. 누르면 화면 아래에서 시트가 올라오고, 묶음별로 칩을 골라 거른다.
 * 고르는 즉시 목록에 반영되고, 바깥이나 "확인"을 누르면 닫힌다.
 * active 면(기본값이 아닌 필터가 하나라도 있으면) 아이콘이 파랗게 바뀐다. 버튼 배경은 없다.
 */
export function FilterSheet({
  groups,
  active,
  onReset,
}: {
  // 묶음마다 값의 종류가 달라서 넓게 받는다
  groups: FilterGroup<any>[];
  active: boolean;
  onReset: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  // 0 이면 다 올라온 상태, 1 이면 화면 밖(아래)
  const hidden = useSharedValue(1);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: (1 - hidden.get()) * 0.4 }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hidden.get() * height }],
  }));

  const show = () => {
    setOpen(true);
    hidden.set(1);
    hidden.set(withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }));
  };
  const close = () => {
    hidden.set(
      withTiming(1, { duration: 180, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) scheduleOnRN(setOpen, false);
      }),
    );
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={active ? '필터 (적용 중)' : '필터'}
        onPress={show}
        hitSlop={6}
        style={styles.button}>
        <SymbolView
          name={{
            ios: 'slider.horizontal.3',
            android: 'tune',
            web: 'tune',
          }}
          size={20.5}
          tintColor={active ? theme.primary : theme.textSoft}
        />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={close}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="닫기" />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, paddingBottom: insets.bottom + 16 },
            sheetStyle,
          ]}>
          <View style={[styles.handle, { backgroundColor: theme.backgroundSelected }]} />

          <View style={styles.header}>
            <ThemedText style={styles.title}>필터</ThemedText>
            {active && (
              <Pressable accessibilityRole="button" onPress={onReset} hitSlop={8}>
                <ThemedText themeColor="textSecondary" style={styles.reset}>
                  초기화
                </ThemedText>
              </Pressable>
            )}
          </View>

          {groups.map((g) => (
            <View key={g.title} style={styles.group}>
              <ThemedText themeColor="textSecondary" style={styles.groupTitle}>
                {g.title}
              </ThemedText>
              <View style={styles.chips}>
                {g.options.map((o) => {
                  const on = o.value === g.value;
                  return (
                    <Pressable
                      key={String(o.value)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => g.onChange(o.value)}
                      style={[
                        styles.chip,
                        // 고른 것만 연회색 바탕에 진한 굵은 글씨, 나머지는 바탕 없이 회색 글씨
                        on && { backgroundColor: theme.backgroundElement },
                      ]}>
                      <ThemedText
                        themeColor={on ? 'text' : 'textSecondary'}
                        style={[styles.chipText, on && styles.chipTextOn]}>
                        {o.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          <View style={styles.footer}>
            <Button label="확인" onPress={close} />
          </View>
        </Animated.View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // 배경 없는 아이콘 버튼. 누르는 칸은 옆 목록·달력 버튼 높이(34)에 맞춘다
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 34,
    height: 34,
    borderRadius: 10,
  },
  backdrop: {
    backgroundColor: '#000',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    gap: 20,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: 600,
  },
  reset: {
    fontSize: 14,
    lineHeight: 20,
  },
  group: {
    gap: 10,
  },
  groupTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 500,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  chip: {
    justifyContent: 'center',
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  chipText: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  chipTextOn: {
    fontWeight: 600,
  },
  footer: {
    paddingTop: 4,
  },
});
