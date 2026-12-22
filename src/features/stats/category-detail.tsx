import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useAssets } from '@/features/assets/api';
import { memberName, useMembers } from '@/features/household/api';
import { SubScreen } from '@/features/settings/menu-parts';
import { AddTransaction } from '@/features/transactions/add-transaction';
import {
  splitCategory,
  useCategories,
  useDeleteTransaction,
  useMonthTransactions,
  type Transaction,
} from '@/features/transactions/api';
import { CategoryIcon } from '@/features/transactions/category-icon';
import { DayHeader, Item, dayTitle } from '@/features/transactions/ledger';
import { MonthPicker } from '@/features/transactions/month-picker';
import { useTheme } from '@/hooks/use-theme';
import { addMonths, formatShortDate, formatWon } from '@/lib/format';

type Props = {
  householdId: string;
  userId: string;
  /** 대분류 id 와 이름 */
  categoryId: string;
  categoryName: string;
  kind: 'income' | 'expense';
  /** 처음 보여줄 달 (통계에서 보던 달) */
  initialMonth: Date;
  /** 통계 그래프에서 이 분류에 쓴 색 */
  color?: string;
  onClose: () => void;
};

/**
 * 통계 분류 상세: 위에 분류 이름·그 달 합계·소분류별 금액, 아래에 그 분류(소분류 포함) 내역을 날짜별로.
 * 달을 넘겨 볼 수 있고, 내역을 누르면 수정, 길게 누르면 삭제 (가계부 탭과 같다).
 */
export function CategoryDetail({
  householdId,
  userId,
  categoryId,
  categoryName,
  kind,
  initialMonth,
  color,
  onClose,
}: Props) {
  const theme = useTheme();
  const [month, setMonth] = useState(initialMonth);
  const [pickingMonth, setPickingMonth] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  // 가계부 탭과 같은 달 내역을 쓴다 (이미 불러온 달이면 바로 보인다)
  const transactions = useMonthTransactions(householdId, month);
  const categories = useCategories(householdId).data;
  const members = useMembers(householdId);
  const assets = useAssets(householdId);
  const remove = useDeleteTransaction(householdId);
  const assetName = (id: string | null) =>
    id ? (assets.data?.find((a) => a.id === id)?.name ?? null) : null;

  const parentOf = (id: string | null) => categories?.find((c) => c.id === id)?.parent_id ?? null;
  const list = (transactions.data ?? []).filter(
    (t) =>
      t.kind === kind && (t.category_id === categoryId || parentOf(t.category_id) === categoryId),
  );
  const total = list.reduce((sum, t) => sum + t.amount, 0);

  // 소분류별 합계 (대분류에 바로 적은 건 "소분류 없음")
  const subTotals = new Map<string, number>();
  for (const t of list) {
    const sub = splitCategory(categories, t.category_id).sub ?? '소분류 없음';
    subTotals.set(sub, (subTotals.get(sub) ?? 0) + t.amount);
  }
  const subs = [...subTotals.entries()].sort((a, b) => b[1] - a[1]);
  const showSubs = subs.length > 1 || (subs.length === 1 && subs[0][0] !== '소분류 없음');

  // 날짜별로 묶는다 (이미 최신순)
  const days: { date: string; items: Transaction[] }[] = [];
  for (const t of list) {
    const last = days[days.length - 1];
    if (last && last.date === t.occurred_on) last.items.push(t);
    else days.push({ date: t.occurred_on, items: [t] });
  }

  const kindColor = kind === 'income' ? theme.income : theme.expense;
  const muted = kind === 'income' ? theme.incomeMuted : theme.expenseMuted;

  function confirmDelete(t: Transaction) {
    Alert.alert(
      '이 내역을 삭제할까요?',
      `${formatShortDate(t.occurred_on)}  ${t.merchant ?? t.category_name ?? ''}  ${formatWon(t.amount)}원`,
      [
        { text: '취소', style: 'cancel' },
        { text: '삭제', style: 'destructive', onPress: () => remove.mutate(t.id) },
      ],
    );
  }

  return (
    <SubScreen title={categoryName} onClose={onClose}>
      {/* 분류 요약: 아이콘, 구분, 그 달 합계 */}
      <View style={styles.summary}>
        <CategoryIcon name={categoryName} size={42} color={color} />
        <View style={styles.summaryText}>
          <ThemedText themeColor="textSecondary" style={styles.summarySub}>
            {month.getMonth() + 1}월 {kind === 'income' ? '수입' : '지출'}
          </ThemedText>
          <ThemedText style={[styles.summaryAmount, { color: kindColor }]}>
            {formatWon(total)}원
          </ThemedText>
        </View>
      </View>

      {/* 소분류별 금액 (소분류가 있을 때만) */}
      {showSubs && (
        <View style={styles.subs}>
          {subs.map(([name, amount]) => (
            <View key={name} style={styles.subRow}>
              <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.subName}>
                {name}
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.subPercent}>
                {total > 0 ? Math.round((amount / total) * 100) : 0}%
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.subAmount}>
                {formatWon(amount)}원
              </ThemedText>
            </View>
          ))}
        </View>
      )}

      <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />
      {/* ‹ 월 › : 가계부 탭과 같은 모양. 오른쪽은 이 달 이 분류 합계 */}
      <View style={[styles.monthRow, { borderColor: theme.backgroundElement }]}>
        <Pressable
          accessibilityLabel="이전 달"
          hitSlop={10}
          onPress={() => setMonth((m) => addMonths(m, -1))}>
          <ThemedText style={styles.arrow}>‹</ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${month.getFullYear()}년 ${month.getMonth() + 1}월, 월 고르기`}
          hitSlop={8}
          onPress={() => setPickingMonth(true)}>
          <ThemedText style={styles.monthLabel}>
            {month.getFullYear()}년 {month.getMonth() + 1}월
          </ThemedText>
        </Pressable>
        <Pressable
          accessibilityLabel="다음 달"
          hitSlop={10}
          onPress={() => setMonth((m) => addMonths(m, 1))}>
          <ThemedText style={styles.arrow}>›</ThemedText>
        </Pressable>
        <View style={styles.flex} />
        {total > 0 && (
          <ThemedText style={[styles.monthTotal, { color: muted }]}>
            {kind === 'income' ? '+' : '-'}
            {formatWon(total)}원
          </ThemedText>
        )}
      </View>

      {days.map((d, i) => {
        const sum = d.items.reduce((s, t) => s + t.amount, 0);
        return (
          <View key={d.date}>
            {i > 0 && <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />}
            <DayHeader
              title={dayTitle(d.date)}
              income={kind === 'income' ? sum : undefined}
              expense={kind === 'expense' ? sum : undefined}
            />
            {d.items.map((t) => {
              const { main, sub } = splitCategory(categories, t.category_id);
              return (
                <Item
                  key={t.id}
                  category={main ?? t.category_name ?? categoryName}
                  subCategory={sub}
                  title={t.merchant ?? t.memo}
                  name={memberName(members.data, t.created_by)}
                  asset={assetName(t.asset_id)}
                  transaction={t}
                  onPress={() => setEditing(t)}
                  onLongPress={() => confirmDelete(t)}
                />
              );
            })}
          </View>
        );
      })}

      {list.length === 0 && (
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          {transactions.isPending ? '불러오는 중…' : '이 달에는 내역이 없어요'}
        </ThemedText>
      )}
      {transactions.error && (
        <ThemedText style={styles.error}>{transactions.error.message}</ThemedText>
      )}

      <AddTransaction
        visible={editing !== null}
        householdId={householdId}
        userId={userId}
        editing={editing}
        onClose={() => setEditing(null)}
      />
      <MonthPicker
        visible={pickingMonth}
        value={month}
        onSelect={setMonth}
        onClose={() => setPickingMonth(false)}
      />
    </SubScreen>
  );
}

/** 가계부 화면과 같은 좌우 여백 */
const SIDE = 17;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 20,
  },
  summaryText: {
    flex: 1,
    gap: 2,
  },
  summarySub: {
    fontSize: 13,
    lineHeight: 18,
  },
  summaryAmount: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: 600,
    fontVariant: ['tabular-nums'],
  },
  subs: {
    // 아이콘(42) + 간격(12) 만큼 들여 쓴다
    paddingLeft: SIDE + 54,
    paddingRight: SIDE,
    paddingBottom: 16,
    marginTop: -8,
    gap: 6,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subName: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  subPercent: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  subAmount: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  band: {
    height: 10,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 14,
    // 아래 날짜별 내역과 나누는 얇은 회색 선 (좌우 끝까지)
    borderBottomWidth: 1,
  },
  monthLabel: {
    fontSize: 17.5,
    lineHeight: 24.5,
    fontWeight: 600,
  },
  arrow: {
    fontSize: 24,
    lineHeight: 26,
  },
  monthTotal: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    textAlign: 'center',
    paddingVertical: 40,
    fontSize: 14,
  },
  error: {
    paddingHorizontal: SIDE,
    paddingTop: 12,
    fontSize: 13,
  },
});
