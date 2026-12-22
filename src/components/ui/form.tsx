import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** 입력 양식의 한 항목: 위에 이름표, 아래에 입력칸. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      {children}
    </View>
  );
}

/** 여러 개 중 하나를 고르는 작은 버튼. 필터 칩과 같은 모양. */
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        // 필터 칩과 같은 모양: 고른 것만 연회색 바탕에 진한 굵은 글씨, 나머지는 바탕 없이 회색 글씨
        selected && { backgroundColor: theme.backgroundElement },
      ]}>
      <ThemedText
        themeColor={selected ? 'text' : 'textSecondary'}
        style={[styles.chipText, selected && styles.chipTextOn]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chips}>{children}</View>;
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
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
});
