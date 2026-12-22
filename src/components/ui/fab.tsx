import { Pressable, StyleSheet, Text } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** 화면 오른쪽 아래에 떠 있는 둥근 + 버튼. 목록 위에 겹쳐서 자리를 차지하지 않는다. */
export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.fab,
        { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
      ]}>
      <Text style={[styles.plus, { color: theme.onPrimary }]}>+</Text>
    </Pressable>
  );
}

/**
 * 목록 맨 아래 줄이 버튼에 가리지 않도록 스크롤 영역 아래에 두는 여백.
 * 화면은 탭 바 위에서 끝나므로 탭 바 높이는 더하지 않는다.
 */
export const FabInset = 88;

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: Spacing.three,
    // 탭 바 바로 위에 붙인다 (화면이 이미 탭 바 위에서 끝난다)
    bottom: Spacing.three,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  plus: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: 300,
  },
});
