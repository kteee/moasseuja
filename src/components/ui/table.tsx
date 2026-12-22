import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * 표의 공통 부품. 엑셀처럼 줄과 칸을 맞추되 격자선은 긋지 않는다.
 * 칸은 여백으로, 줄은 아주 옅은 가로선 하나로, 묶음은 옅은 회색 띠로 구분한다.
 */
export function useTableColors() {
  const theme = useTheme();
  return {
    /** 줄 사이 가로선 색 (거의 안 보일 만큼 옅게) */
    line: { borderColor: theme.backgroundElement, backgroundColor: theme.surface },
    /** 머리글 행 배경 (바탕과 같다. 글씨 색으로만 구분한다) */
    head: { backgroundColor: theme.surface },
    /** 묶음(날짜·종류) 줄 배경 */
    band: { backgroundColor: theme.backgroundElement },
  };
}

type CellProps = {
  text: string;
  width?: number;
  flex?: boolean;
  header?: boolean;
  bold?: boolean;
  align?: 'left' | 'right' | 'center';
  color?: string;
  /** 예전 격자선용. 지금은 쓰지 않지만 부르는 쪽을 그대로 두려고 남긴다 */
  last?: boolean;
};

export function Cell({ text, width, flex, header, bold, align = 'left', color }: CellProps) {
  return (
    <View
      style={[
        tableStyles.cell,
        flex ? tableStyles.flex : { width },
      ]}>
      <ThemedText
        numberOfLines={1}
        type={bold ? 'smallBold' : 'small'}
        themeColor={header ? 'textSecondary' : undefined}
        style={[tableStyles.number, { textAlign: align }, color ? { color } : null]}>
        {text}
      </ThemedText>
    </View>
  );
}

/** 묶음 줄: 왼쪽에 제목, 오른쪽에 소계. */
export function BandRow({ title, note }: { title: string; note?: string }) {
  const { line, band } = useTableColors();
  return (
    <View style={[tableStyles.row, tableStyles.rowTop, tableStyles.band, line, band]}>
      <ThemedText type="smallBold">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={tableStyles.number}>
        {note ?? ''}
      </ThemedText>
    </View>
  );
}

const LINE = 1;

export const tableStyles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  table: {},
  row: {
    flexDirection: 'row',
  },
  rowTop: {
    borderTopWidth: LINE,
  },
  band: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  cell: {
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  number: {
    fontVariant: ['tabular-nums'],
  },
});
