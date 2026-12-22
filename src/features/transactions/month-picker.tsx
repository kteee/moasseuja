import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

const MONTHS = Array.from({ length: 12 }, (_, i) => i);

/** 아래에서 올라오는 월 고르기. 위에서 연도를 넘기고, 12달 중 하나를 누르면 그 달로 간다. */
export function MonthPicker({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: Date;
  onSelect: (month: Date) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [year, setYear] = useState(value.getFullYear());

  const now = new Date();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      // 열 때마다 지금 보고 있는 달의 연도부터 보여준다
      onShow={() => setYear(value.getFullYear())}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="닫기" />
      <View
        style={[
          styles.sheet,
          { backgroundColor: theme.surface, paddingBottom: insets.bottom + 20 },
        ]}>
        <View style={styles.yearRow}>
          <Pressable accessibilityLabel="이전 해" hitSlop={10} onPress={() => setYear(year - 1)}>
            <ThemedText style={styles.arrow}>‹</ThemedText>
          </Pressable>
          <ThemedText style={styles.year}>{year}년</ThemedText>
          <Pressable accessibilityLabel="다음 해" hitSlop={10} onPress={() => setYear(year + 1)}>
            <ThemedText style={styles.arrow}>›</ThemedText>
          </Pressable>
        </View>

        <View style={styles.grid}>
          {MONTHS.map((m) => {
            const selected = year === value.getFullYear() && m === value.getMonth();
            const isNow = year === now.getFullYear() && m === now.getMonth();
            return (
              <View key={m} style={styles.cell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    onSelect(new Date(year, m, 1));
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.monthButton,
                    selected
                      ? { backgroundColor: theme.primary }
                      : pressed && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <ThemedText
                    style={[
                      styles.monthText,
                      (selected || isNow) && styles.monthTextStrong,
                      selected && { color: theme.onPrimary },
                    ]}>
                    {m + 1}월
                  </ThemedText>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingHorizontal: 15,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    paddingBottom: 16,
  },
  arrow: {
    fontSize: 24,
    lineHeight: 26,
  },
  year: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: 700,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '25%',
    padding: 4,
  },
  monthButton: {
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  monthText: {
    fontSize: 15,
    lineHeight: 21,
  },
  monthTextStrong: {
    fontWeight: 700,
  },
});
