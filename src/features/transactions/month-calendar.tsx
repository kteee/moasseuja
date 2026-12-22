import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { Transaction } from '@/features/transactions/api';
import { useTheme } from '@/hooks/use-theme';
import { formatWon, toDateString } from '@/lib/format';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 칸 안에 들어가게 금액을 줄여 쓴다: 12,345 → 1.2만, 1,234,567 → 123만 */
function short(amount: number) {
  if (amount < 10000) return formatWon(amount);
  const man = amount / 10000;
  return `${man < 100 ? Math.round(man * 10) / 10 : Math.round(man)}만`;
}

/**
 * 가계부 달력 보기: 한 달을 일~토 칸으로 나누고, 날마다 수입(파랑)·지출(빨강) 합계를 작게 적는다.
 * 날을 누르면 그날이 골라지고, 아래에 그날 내역이 나온다 (목록은 부르는 쪽이 그린다).
 */
export function MonthCalendar({
  month,
  rows,
  selected,
  onSelect,
}: {
  month: Date;
  rows: Transaction[];
  /** 고른 날 "YYYY-MM-DD" */
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const theme = useTheme();
  const year = month.getFullYear();
  const m = month.getMonth();
  const firstWeekday = new Date(year, m, 1).getDay();
  const days = new Date(year, m + 1, 0).getDate();
  const today = toDateString(new Date());

  // 날짜별 수입·지출 합계
  const sums = new Map<string, { income: number; expense: number }>();
  for (const t of rows) {
    if (t.kind === 'transfer') continue;
    const s = sums.get(t.occurred_on) ?? { income: 0, expense: 0 };
    s[t.kind] += t.amount;
    sums.set(t.occurred_on, s);
  }

  // 앞쪽 빈칸 + 1일~말일 + 뒤쪽 빈칸 (7칸씩 줄)
  const cells: (number | null)[] = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  return (
    <View style={styles.container}>
      <View style={styles.week}>
        {WEEKDAYS.map((d, i) => (
          <ThemedText
            key={d}
            themeColor="textSecondary"
            style={[
              styles.weekday,
              i === 0 && { color: theme.expenseMuted },
              i === 6 && { color: theme.incomeMuted },
            ]}>
            {d}
          </ThemedText>
        ))}
      </View>

      {weeks.map((week, w) => (
        <View key={w} style={[styles.week, { borderColor: theme.backgroundElement }, styles.row]}>
          {week.map((day, i) => {
            if (day === null) return <View key={i} style={styles.cell} />;
            const date = toDateString(new Date(year, m, day));
            const sum = sums.get(date);
            const picked = date === selected;
            const isToday = date === today;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${m + 1}월 ${day}일${sum ? `, 수입 ${formatWon(sum.income)}원, 지출 ${formatWon(sum.expense)}원` : ''}`}
                accessibilityState={{ selected: picked }}
                onPress={() => onSelect(date)}
                style={[styles.cell, picked && { backgroundColor: theme.backgroundElement }]}>
                <View style={[styles.dayCircle, isToday && { backgroundColor: theme.primary }]}>
                  <ThemedText
                    style={[
                      styles.day,
                      i === 0 && { color: theme.expenseMuted },
                      i === 6 && { color: theme.incomeMuted },
                      isToday && styles.todayText,
                    ]}>
                    {day}
                  </ThemedText>
                </View>
                {sum && sum.income > 0 && (
                  <ThemedText
                    numberOfLines={1}
                    style={[styles.amount, { color: theme.incomeMuted }]}>
                    +{short(sum.income)}
                  </ThemedText>
                )}
                {sum && sum.expense > 0 && (
                  <ThemedText
                    numberOfLines={1}
                    style={[styles.amount, { color: theme.expenseMuted }]}>
                    -{short(sum.expense)}
                  </ThemedText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 6,
  },
  week: {
    flexDirection: 'row',
  },
  row: {
    borderTopWidth: 1,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12.5,
    lineHeight: 18,
    paddingBottom: 6,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    minHeight: 64,
    paddingTop: 5,
    paddingBottom: 4,
    borderRadius: 8,
  },
  dayCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
    borderRadius: 12,
    marginBottom: 2,
  },
  day: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  todayText: {
    color: '#ffffff',
    fontWeight: 600,
  },
  amount: {
    fontSize: 10.5,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
    // 날짜는 가운데, 금액만 칸 오른쪽에 붙인다
    alignSelf: 'stretch',
    textAlign: 'right',
  },
});
