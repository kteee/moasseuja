import { StyleSheet, View } from 'react-native';

import { useCurrent } from '@/features/household/use-current';
import { useTheme } from '@/hooks/use-theme';

/**
 * 화면 맨 아래(하단 탭 바로 위)에 긋는 회색 구분선.
 * 하단 탭은 안드로이드 기본 부품이라 테두리를 줄 수 없어서, 탭 화면마다 이걸 깔아 둔다.
 */
export function TabBarDivider() {
  const theme = useTheme();
  // 하단 탭이 숨겨진 시작 화면에서는 선도 긋지 않는다
  const ready = useCurrent().status === 'ready';
  if (!ready) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.line, { backgroundColor: theme.backgroundSelected }]}
    />
  );
}

const styles = StyleSheet.create({
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
  },
});
