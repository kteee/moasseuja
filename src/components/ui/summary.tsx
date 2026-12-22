import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

type Item = { label: string; value: string; color?: string };

/**
 * 화면 위쪽 요약: 작은 회색 이름 아래에 금액.
 * 기본: 칸마다 왼쪽 정렬, 칸 사이에 짧은 세로선.
 * boxed: 둥근 테두리 상자 안에 칸마다 가운데 정렬, 세로선 없음.
 * centered: 선 없이 칸마다 가운데 정렬. 위아래 여백도 좁게 (가계부 화면용).
 */
export function Summary({
  items,
  boxed = false,
  centered = false,
  regular = false,
}: {
  items: Item[];
  boxed?: boolean;
  centered?: boolean;
  /** 금액을 굵게 하지 않는다 */
  regular?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={
        boxed
          ? [styles.box, { borderColor: theme.backgroundSelected }]
          : centered
            ? styles.plain
            : styles.card
      }>
      {items.map((item, i) => (
        <Fragment key={item.label}>
          {!boxed && !centered && i > 0 && (
            <View style={[styles.divider, { backgroundColor: theme.backgroundSelected }]} />
          )}
          <View style={[styles.item, (boxed || centered) && styles.itemCentered]}>
            <ThemedText themeColor="textSecondary" style={styles.label}>
              {item.label}
            </ThemedText>
            <ThemedText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              style={[
                styles.value,
                regular && styles.valueRegular,
                { color: item.color ?? theme.text },
              ]}>
              {item.value}
            </ThemedText>
          </View>
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    marginHorizontal: 15,
    marginTop: 4,
    marginBottom: 6,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 16,
  },
  plain: {
    flexDirection: 'row',
    paddingTop: 2,
    paddingBottom: 6,
    paddingHorizontal: 4,
  },
  itemCentered: {
    alignItems: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingTop: 7,
    paddingBottom: 14,
  },
  valueRegular: {
    fontWeight: 400,
  },
  divider: {
    width: StyleSheet.hairlineWidth * 2,
    height: 34,
    marginHorizontal: 14,
  },
  item: {
    flex: 1,
    gap: 3,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
  },
  value: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: 600,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
});
