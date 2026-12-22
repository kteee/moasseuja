import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { type Asset, useAssetMovements } from '@/features/assets/api';
import { AssetIcon } from '@/features/assets/asset-icon';
import { signed } from '@/features/assets/net-worth-trend';
import { memberName, useMembers } from '@/features/household/api';
import { SubScreen } from '@/features/settings/menu-parts';
import { AddTransaction } from '@/features/transactions/add-transaction';
import {
  splitCategory,
  useAssetTransactions,
  useCategories,
  useDeleteTransaction,
  type Transaction,
} from '@/features/transactions/api';
import { DayHeader, Item, dayTitle } from '@/features/transactions/ledger';
import { useTheme } from '@/hooks/use-theme';
import { MonthPicker } from '@/features/transactions/month-picker';
import { addMonths, formatShortDate, formatWon, toDateString } from '@/lib/format';

type Props = {
  asset: Asset;
  /** 자산 그룹 아이콘·이름 */
  groupIcon: string;
  groupName: string;
  householdId: string;
  userId: string;
  /** 다른 자산 이름 (이체 "보낸 → 받은" 에 쓴다) */
  assetName: (id: string | null) => string | null;
  onClose: () => void;
  onEdit: () => void;
};

/**
 * 자산 상세: 위에 자산 이름·금액, 오른쪽 위 "수정". 아래에 이 자산으로 쓰고 받고 옮긴 내역을 날짜별로.
 * 내역을 누르면 내역 수정, 길게 누르면 삭제 (가계부 탭과 같다).
 */
export function AssetDetail({
  asset,
  groupIcon,
  groupName,
  householdId,
  userId,
  assetName,
  onClose,
  onEdit,
}: Props) {
  const theme = useTheme();
  const [month, setMonth] = useState(() => new Date());
  const [pickingMonth, setPickingMonth] = useState(false);
  const rows = useAssetTransactions(householdId, asset.id, month);
  // 잔액 계산용: 이 달 말일까지의 금액 변동
  const nextMonth = toDateString(addMonths(new Date(month.getFullYear(), month.getMonth(), 1), 1));
  const movements = useAssetMovements(householdId, asset.id, nextMonth);
  const categories = useCategories(householdId).data;
  const members = useMembers(householdId);
  const remove = useDeleteTransaction(householdId);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const list = rows.data ?? [];
  // 날짜별로 묶는다 (이미 최신순이라 순서대로 모으면 된다)
  const days: { date: string; items: Transaction[] }[] = [];
  for (const t of list) {
    const last = days[days.length - 1];
    if (last && last.date === t.occurred_on) last.items.push(t);
    else days.push({ date: t.occurred_on, items: [t] });
  }
  /** 이 자산 기준으로 들어온 돈인지 (수입, 또는 이 자산이 받은 이체) */
  const isIn = (t: Transaction) =>
    t.kind === 'income' || (t.kind === 'transfer' && t.to_asset_id === asset.id);

  /** 이 내역이 이 자산 금액을 얼마나 바꿨는지 (부채는 갚을 돈이 늘면 +) */
  const delta = (t: Transaction) => {
    const d = isIn(t) ? t.amount : -t.amount;
    return asset.debt ? -d : d;
  };
  // 내역마다 그 내역 직후 잔액. 날짜 끝 잔액(그날까지 변동 합)에서 같은 날 더 늦은 내역만큼 거꾸로 뺀다
  const balances = new Map<string, number>();
  if (movements.data) {
    for (const d of days) {
      let bal = movements.data.filter((m) => m.on <= d.date).reduce((s, m) => s + m.amount, 0);
      for (const t of d.items) {
        balances.set(t.id, bal);
        bal -= delta(t);
      }
    }
  }

  const monthIn = list.filter(isIn).reduce((sum, t) => sum + t.amount, 0);
  const monthOut = list.filter((t) => !isIn(t)).reduce((sum, t) => sum + t.amount, 0);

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
    <SubScreen
      title={asset.name}
      onClose={onClose}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="자산 수정"
          onPress={onEdit}
          style={({ pressed }) => [
            styles.editButton,
            { backgroundColor: pressed ? theme.backgroundElement : theme.backgroundSubtle },
          ]}>
          <ThemedText style={styles.editText}>수정</ThemedText>
        </Pressable>
      }>
      {/* 자산 요약: 그룹 아이콘, 그룹·소유, 지금 금액 */}
      <View style={styles.summary}>
        <AssetIcon icon={groupIcon} />
        <View style={styles.summaryText}>
          <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.summarySub}>
            {groupName} · {asset.owner_id ? memberName(members.data, asset.owner_id) : '공동'}
            {asset.memo ? ` · ${asset.memo}` : ''}
          </ThemedText>
          <ThemedText
            style={[styles.summaryAmount, { color: asset.debt ? theme.expense : theme.text }]}>
            {signed(asset.amount)}원
          </ThemedText>
        </View>
      </View>

      {/* 자산 요약과 월 사이 회색 띠. 월 줄 아래는 띠 없이 바로 날짜별 내역 */}
      <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />
      {/* ‹ 월 › : 가계부 탭과 같은 모양. 오른쪽은 이 달 이 자산의 들어온 돈·나간 돈 */}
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
        {monthIn > 0 && (
          <ThemedText style={[styles.monthTotal, { color: theme.incomeMuted }]}>
            +{formatWon(monthIn)}원
          </ThemedText>
        )}
        {monthOut > 0 && (
          <ThemedText style={[styles.monthTotal, { color: theme.expenseMuted }]}>
            -{formatWon(monthOut)}원
          </ThemedText>
        )}
      </View>

      {days.map((d, i) => {
        const income = d.items.filter(isIn).reduce((sum, t) => sum + t.amount, 0);
        const expense = d.items.filter((t) => !isIn(t)).reduce((sum, t) => sum + t.amount, 0);
        return (
          <View key={d.date}>
            {i > 0 && <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />}
            <DayHeader title={dayTitle(d.date)} income={income} expense={expense} />
            {d.items.map((t) => {
              const { main, sub } = splitCategory(categories, t.category_id);
              const category = t.kind === 'transfer' ? '이체' : (main ?? t.category_name ?? '-');
              return (
                <Item
                  key={t.id}
                  category={category}
                  subCategory={t.kind === 'transfer' ? null : sub}
                  sub={
                    t.kind === 'transfer'
                      ? `${assetName(t.asset_id) ?? '?'} → ${assetName(t.to_asset_id) ?? '?'}`
                      : undefined
                  }
                  title={t.merchant ?? t.memo}
                  name={memberName(members.data, t.created_by)}
                  balance={balances.has(t.id) ? `잔액 ${signed(balances.get(t.id)!)}원` : undefined}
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
          {rows.isPending ? '불러오는 중…' : '이 달에는 내역이 없어요'}
        </ThemedText>
      )}
      {rows.error && <ThemedText style={styles.error}>{rows.error.message}</ThemedText>}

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
  editButton: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  editText: {
    fontSize: 13,
    lineHeight: 18,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 20,
  },
  flex: {
    flex: 1,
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
  band: {
    height: 10,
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
