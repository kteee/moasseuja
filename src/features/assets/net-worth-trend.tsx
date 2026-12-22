import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { type MonthTotal, useNetWorthHistory } from '@/features/assets/api';
import { useTheme } from '@/hooks/use-theme';
import { formatWon, parseDateString, toDateString } from '@/lib/format';

export type TrendRow = { month: Date; assets: number; debts: number; known: boolean };

export function signed(amount: number) {
  return `${amount < 0 ? '-' : ''}${formatWon(Math.abs(amount))}`;
}

/** DB 에서 받은 달별 합계를 화면용으로 바꾼다 (이번 달이 맨 앞). */
export function toTrendRows(history: MonthTotal[]): TrendRow[] {
  return history.map((h) => ({
    month: parseDateString(h.month),
    assets: h.assets,
    debts: h.debts,
    known: h.known,
  }));
}

/** 그래프 막대 칸 높이 */
const CHART_HEIGHT = 170;

/** 월별 추이 전체 화면: 합계(자산-부채) 막대그래프와 달마다 한 줄 목록. */
export function NetWorthTrend({
  householdId,
  onClose,
}: {
  householdId: string;
  onClose: () => void;
}) {
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <TrendScreen householdId={householdId} onClose={onClose} />
    </Modal>
  );
}

/** 연도를 넘기며 그 해 1월~12월(올해는 이번 달까지)을 본다. */
function TrendScreen({ householdId, onClose }: { householdId: string; onClose: () => void }) {
  const theme = useTheme();
  const now = new Date();
  const thisYear = now.getFullYear();
  const [year, setYear] = useState(thisYear);
  // DB 는 "이번 달부터 거꾸로 N달"을 주므로, 고른 해 1월까지 닿게 N 을 잡는다
  const months = (thisYear - year) * 12 + now.getMonth() + 1;
  const history = useNetWorthHistory(householdId, months);
  const rows = toTrendRows(history.data ?? []).filter((r) => r.month.getFullYear() === year);

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.header}>
          <Pressable accessibilityLabel="뒤로" onPress={onClose} hitSlop={10}>
            <SymbolView
              name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
              size={24}
              tintColor={theme.text}
            />
          </Pressable>
          <ThemedText style={styles.title}>월별 추이</ThemedText>
        </View>

        {/* ‹ 2026년 › : 해를 넘긴다 (올해 다음은 없음) */}
        <View style={styles.yearRow}>
          <Pressable accessibilityLabel="이전 해" hitSlop={10} onPress={() => setYear(year - 1)}>
            <ThemedText style={styles.arrow}>‹</ThemedText>
          </Pressable>
          <ThemedText style={styles.yearLabel}>{year}년</ThemedText>
          <Pressable
            accessibilityLabel="다음 해"
            hitSlop={10}
            disabled={year >= thisYear}
            onPress={() => setYear(year + 1)}>
            <ThemedText
              style={[styles.arrow, year >= thisYear && { color: theme.backgroundSelected }]}>
              ›
            </ThemedText>
          </Pressable>
        </View>

        {history.isPending ? (
          <ThemedText themeColor="textSecondary" style={styles.empty}>
            불러오는 중…
          </ThemedText>
        ) : (
          <YearBody key={year} rows={rows} />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

/** 한 해의 그래프와 달별 목록 (해를 바꾸면 새로 그려서 고른 막대가 초기화된다) */
function YearBody({ rows }: { rows: TrendRow[] }) {
  const theme = useTheme();
  // 그래프는 왼쪽이 옛날. 기록이 시작되기 전 달은 빼고 그린다.
  const known = [...rows].reverse().filter((r) => r.known);
  const [picked, setPicked] = useState(known.length - 1);
  const current = known[picked];

  const nets = known.map((r) => r.assets - r.debts);
  const top = Math.max(0, ...nets);
  const bottom = Math.min(0, ...nets);
  const span = top - bottom || 1;
  // 0 선의 위치 (그래프 아래에서부터)
  const zero = (-bottom / span) * CHART_HEIGHT;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* 고른 달의 합계 (막대를 누르면 바뀐다) */}
      {current && (
        <View style={styles.picked}>
          <ThemedText themeColor="textSecondary" style={styles.pickedMonth}>
            {current.month.getFullYear()}년 {current.month.getMonth() + 1}월 합계
          </ThemedText>
          <ThemedText style={styles.pickedValue}>
            {signed(current.assets - current.debts)}원
          </ThemedText>
        </View>
      )}

      {/* 막대그래프: 0 선 위는 위로, 아래는 아래로 자란다 */}
      {known.length > 0 ? (
        <View style={styles.chart}>
          <View
            style={[
              styles.zeroLine,
              { bottom: zero + LABEL_HEIGHT, backgroundColor: theme.backgroundSelected },
            ]}
          />
          {/* 0원 기준선 표시: 선 오른쪽 끝 위에 작게 */}
          <ThemedText
            themeColor="textSecondary"
            style={[styles.zeroLabel, { bottom: zero + LABEL_HEIGHT + 2 }]}>
            0원
          </ThemedText>
          {known.map((r, i) => {
            const net = r.assets - r.debts;
            const height = Math.max(2, (Math.abs(net) / span) * CHART_HEIGHT);
            const on = i === picked;
            return (
              <Pressable
                key={toDateString(r.month)}
                accessibilityRole="button"
                accessibilityLabel={`${r.month.getMonth() + 1}월 ${signed(net)}원`}
                onPress={() => setPicked(i)}
                style={styles.barSlot}>
                <View style={{ height: CHART_HEIGHT }}>
                  <View
                    style={[
                      styles.bar,
                      net >= 0 ? { bottom: zero } : { bottom: zero - height },
                      {
                        height,
                        backgroundColor: on
                          ? net >= 0
                            ? theme.primary
                            : theme.expense
                          : theme.backgroundSelected,
                      },
                    ]}
                  />
                </View>
                <ThemedText
                  themeColor={on ? 'text' : 'textSecondary'}
                  style={[styles.barLabel, on && styles.bold]}>
                  {r.month.getMonth() + 1}월
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          아직 기록이 없어요
        </ThemedText>
      )}

      {/* 안내: 느낌표 아이콘 + 한 줄 */}
      <View style={styles.note}>
        <SymbolView
          name={{ ios: 'exclamationmark.circle', android: 'error', web: 'error' }}
          size={14}
          tintColor={theme.textSecondary}
        />
        <ThemedText themeColor="textSecondary" style={styles.noteText}>
          매달 말일 기준 합계로 계산됩니다.
        </ThemedText>
      </View>

      <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />

      {/* 달마다 한 줄: 왼쪽 월, 오른쪽 합계와 그 아래 자산·부채 */}
      {rows.map((row, i) => (
        <View
          key={toDateString(row.month)}
          style={[styles.row, { borderColor: theme.backgroundElement }]}>
          <ThemedText
            themeColor={i === 0 ? 'text' : 'textSecondary'}
            style={[styles.rowMonth, i === 0 && styles.bold]}>
            {row.month.getFullYear()}년 {row.month.getMonth() + 1}월
          </ThemedText>
          <View style={styles.rowRight}>
            <ThemedText style={[styles.rowAmount, i === 0 && styles.bold]}>
              {row.known ? `${signed(row.assets - row.debts)}원` : '-'}
            </ThemedText>
            {row.known && (
              <ThemedText themeColor="textSecondary" style={styles.rowSub}>
                자산 {signed(row.assets)} | 부채 {signed(row.debts)}
              </ThemedText>
            )}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

/** 막대 아래 월 글씨 칸 높이 */
const LABEL_HEIGHT = 24;
const SIDE = 17;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 12,
  },
  title: {
    fontSize: 18.5,
    lineHeight: 25,
    fontWeight: 600,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: SIDE,
    paddingBottom: 6,
  },
  yearLabel: {
    fontSize: 17.5,
    lineHeight: 24.5,
    fontWeight: 600,
  },
  arrow: {
    fontSize: 24,
    lineHeight: 26,
  },
  content: {
    paddingBottom: 40,
  },
  picked: {
    gap: 2,
    paddingHorizontal: SIDE,
    paddingTop: 6,
  },
  pickedMonth: {
    fontSize: 13,
    lineHeight: 18,
  },
  pickedValue: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: 600,
    fontVariant: ['tabular-nums'],
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: SIDE,
    // 막대가 전부 0원 아래일 때 기준선이 합계 글씨에 붙지 않게
    paddingTop: 44,
  },
  zeroLine: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
    height: 1,
  },
  zeroLabel: {
    position: 'absolute',
    right: SIDE,
    fontSize: 10.5,
    lineHeight: 14,
  },
  barSlot: {
    flex: 1,
    alignItems: 'center',
  },
  bar: {
    position: 'absolute',
    alignSelf: 'center',
    width: 18,
    borderRadius: 5,
  },
  barLabel: {
    height: LABEL_HEIGHT,
    paddingTop: 6,
    fontSize: 11.5,
    lineHeight: 16,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SIDE,
    paddingTop: 14,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 17,
  },
  band: {
    height: 13,
    marginTop: 18,
    marginBottom: 4,
  },
  // 달마다 아래 회색 선 (좌우 끝까지)
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  rowMonth: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rowAmount: {
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  rowSub: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  bold: {
    fontWeight: 600,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: 40,
  },
});
