import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { RowInset, RowRadius } from '@/constants/theme';
import { budgetFor, useBudgets, useSetBudget } from '@/features/budget/api';
import { type Household } from '@/features/household/api';
import { HouseholdPicker } from '@/features/household/household-picker';
import { useStatRows } from '@/features/stats/api';
import { useCategories } from '@/features/transactions/api';
import { CategoryIcon } from '@/features/transactions/category-icon';
import { MonthPicker } from '@/features/transactions/month-picker';
import { useTheme } from '@/hooks/use-theme';
import { addMonths, formatWon } from '@/lib/format';

const SIDE = 17;
/** 80% 를 넘으면 주황 */
const WARN_COLOR = '#E07A1F';

/** 사용 비율에 따른 막대 색: 80% 미만 파랑, 100% 미만 주황, 넘으면 빨강 */
function barColor(used: number, budget: number, primary: string, over: string) {
  const ratio = used / budget;
  if (ratio >= 1) return over;
  if (ratio >= 0.8) return WARN_COLOR;
  return primary;
}

/** 무엇의 예산을 고치는 중인지. categoryId null 이면 전체 예산 */
type Editing = { categoryId: string | null; name: string; current: number | null };

/** 예산 탭: 전체 월 예산 + 지출 대분류별 예산. 한 번 정하면 다음 달에도 이어진다. */
export function BudgetBoard({
  household,
  households,
  userId,
}: {
  household: Household;
  households: Household[];
  userId: string;
}) {
  const theme = useTheme();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [picking, setPicking] = useState(false);
  const [pickingMonth, setPickingMonth] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [digits, setDigits] = useState('');

  const budgets = useBudgets(household.id);
  const stats = useStatRows(household.id, month, 1);
  const categories = useCategories(household.id);
  const setBudget = useSetBudget(household.id);

  // 이 달 지출: 전체, 그리고 대분류마다 (소분류 지출은 대분류에 더한다)
  const mains = (categories.data ?? []).filter((c) => c.kind === 'expense' && !c.parent_id);
  const mainOf = new Map<string, string>();
  for (const c of categories.data ?? []) mainOf.set(c.id, c.parent_id ?? c.id);
  let spent = 0;
  const spentBy = new Map<string, number>();
  for (const r of stats.data ?? []) {
    if (r.kind !== 'expense') continue;
    spent += r.amount;
    const main = r.category_id ? mainOf.get(r.category_id) : undefined;
    if (main) spentBy.set(main, (spentBy.get(main) ?? 0) + r.amount);
  }

  const total = budgetFor(budgets.data, null, month);
  const rows = mains
    .map((c) => ({
      id: c.id,
      name: c.name,
      budget: budgetFor(budgets.data, c.id, month),
      spent: spentBy.get(c.id) ?? 0,
    }))
    // 예산 있는 분류 먼저, 그 안에서는 많이 쓴 순
    .sort((a, b) => Number(b.budget !== null) - Number(a.budget !== null) || b.spent - a.spent);
  const categorySum = rows.reduce((s, r) => s + (r.budget ?? 0), 0);

  const openEdit = (e: Editing) => {
    setBudget.reset();
    setDigits(e.current ? String(e.current) : '');
    setEditing(e);
  };

  const error = budgets.error ?? stats.error ?? categories.error;
  const monthName = `${month.getMonth() + 1}월`;

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 제목 줄: 다른 탭과 같은 모양 */}
        <View style={styles.titleRow}>
          <ThemedText style={styles.pageTitle}>예산</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`가계부 변경, 지금 ${household.name}`}
            hitSlop={8}
            onPress={() => setPicking(true)}
            style={styles.householdButton}>
            <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.householdName}>
              {household.name}
            </ThemedText>
            <SymbolView
              name={{
                ios: 'chevron.down',
                android: 'keyboard_arrow_down',
                web: 'keyboard_arrow_down',
              }}
              size={18}
              tintColor={theme.textSecondary}
            />
          </Pressable>
        </View>

        {/* ‹ 월 › */}
        <View style={styles.monthRow}>
          <Pressable
            accessibilityLabel="이전 달"
            hitSlop={10}
            onPress={() => setMonth((m) => addMonths(m, -1))}>
            <ThemedText style={styles.arrow}>‹</ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${month.getFullYear()}년 ${monthName}, 월 고르기`}
            hitSlop={8}
            onPress={() => setPickingMonth(true)}>
            <ThemedText style={styles.monthLabel}>
              {month.getFullYear()}년 {monthName}
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityLabel="다음 달"
            hitSlop={10}
            onPress={() => setMonth((m) => addMonths(m, 1))}>
            <ThemedText style={styles.arrow}>›</ThemedText>
          </Pressable>
        </View>

        {/* ── 전체 예산 ── */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${monthName} 전체 예산 정하기`}
          onPress={() => openEdit({ categoryId: null, name: '전체', current: total })}
          style={({ pressed }) => [
            styles.totalCard,
            { backgroundColor: pressed ? theme.backgroundElement : theme.backgroundSubtle },
          ]}>
          <View style={styles.totalHead}>
            <ThemedText themeColor="textSecondary" style={styles.totalLabel}>
              {monthName} 예산
            </ThemedText>
            <ThemedText style={[styles.editText, { color: theme.primary }]}>
              {total === null ? '정하기' : '수정'}
            </ThemedText>
          </View>
          {total === null ? (
            <ThemedText themeColor="textSecondary" style={styles.noBudget}>
              아직 예산이 없어요. 눌러서 정해 보세요.
            </ThemedText>
          ) : (
            <>
              <ThemedText style={styles.totalAmount}>{formatWon(total)}원</ThemedText>
              <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.min(100, (spent / total) * 100)}%`,
                      backgroundColor: barColor(spent, total, theme.primary, theme.expense),
                    },
                  ]}
                />
              </View>
              <View style={styles.totalFoot}>
                <ThemedText themeColor="textSecondary" style={styles.footText}>
                  {formatWon(spent)}원 사용
                </ThemedText>
                <ThemedText
                  style={[
                    styles.footText,
                    styles.footStrong,
                    { color: spent > total ? theme.expense : theme.text },
                  ]}>
                  {spent > total
                    ? `${formatWon(spent - total)}원 초과`
                    : `${formatWon(total - spent)}원 남음`}
                </ThemedText>
              </View>
            </>
          )}
        </Pressable>

        <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />

        {/* ── 분류별 예산 ── */}
        <View style={styles.sectionHead}>
          <ThemedText themeColor="textSecondary" style={styles.sectionTitle}>
            분류별 예산
          </ThemedText>
          {/* 분류 합계와 전체 예산의 차이: 남으면 미배정, 넘치면 아래 빨간 안내 */}
          {categorySum > 0 && (
            <ThemedText themeColor="textSecondary" style={styles.sectionTitle}>
              합계 {formatWon(categorySum)}원
              {total !== null && categorySum <= total
                ? ` · 미배정 ${formatWon(total - categorySum)}원`
                : ''}
            </ThemedText>
          )}
        </View>
        {total !== null && categorySum > total && (
          <View style={[styles.overNote, { backgroundColor: theme.expenseSoft }]}>
            <ThemedText style={[styles.overText, { color: theme.expense }]}>
              분류 예산 합계가 전체 예산보다 {formatWon(categorySum - total)}원 많아요.
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              disabled={setBudget.isPending}
              hitSlop={8}
              onPress={() => setBudget.mutate({ categoryId: null, month, amount: categorySum })}>
              <ThemedText style={[styles.overAction, { color: theme.expense }]}>
                전체 예산을 합계로 맞추기
              </ThemedText>
            </Pressable>
          </View>
        )}
        {rows.map((r) => (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityLabel={`${r.name} 예산 정하기`}
            onPress={() => openEdit({ categoryId: r.id, name: r.name, current: r.budget })}
            style={({ pressed }) => [
              styles.item,
              pressed && { backgroundColor: theme.backgroundElement },
            ]}>
            <CategoryIcon name={r.name} size={42} />
            <View style={styles.itemBody}>
              <View style={styles.itemTop}>
                <ThemedText numberOfLines={1} style={styles.itemTitle}>
                  {r.name}
                </ThemedText>
                {r.budget === null ? (
                  <ThemedText themeColor="textSecondary" style={styles.itemRight}>
                    {r.spent > 0 ? `${formatWon(r.spent)}원 사용` : '예산 없음'}
                  </ThemedText>
                ) : (
                  <ThemedText
                    style={[
                      styles.itemRight,
                      { color: r.spent > r.budget ? theme.expense : theme.text },
                    ]}>
                    {r.spent > r.budget
                      ? `${formatWon(r.spent - r.budget)}원 초과`
                      : `${formatWon(r.budget - r.spent)}원 남음`}
                  </ThemedText>
                )}
              </View>
              {r.budget !== null && (
                <>
                  <View style={[styles.itemTrack, { backgroundColor: theme.backgroundElement }]}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${Math.min(100, (r.spent / r.budget) * 100)}%`,
                          backgroundColor: barColor(
                            r.spent,
                            r.budget,
                            theme.primary,
                            theme.expense,
                          ),
                        },
                      ]}
                    />
                  </View>
                  <ThemedText themeColor="textSecondary" style={styles.itemSub}>
                    {formatWon(r.spent)} / {formatWon(r.budget)}원
                  </ThemedText>
                </>
              )}
            </View>
          </Pressable>
        ))}
        {rows.length === 0 && (
          <ThemedText themeColor="textSecondary" style={styles.empty}>
            {categories.isPending ? '불러오는 중…' : '지출 분류가 없어요'}
          </ThemedText>
        )}

        {error && (
          <ThemedText style={[styles.error, { color: theme.expense }]}>{error.message}</ThemedText>
        )}
      </ScrollView>

      {/* 예산 정하기 시트 */}
      {editing && (
        <BottomSheet
          title={editing.categoryId === null ? `${monthName} 전체 예산` : `${editing.name} 예산`}
          onClose={() => setEditing(null)}>
          {(close) => {
            const amount = digits === '' ? 0 : Number(digits);
            const save = (value: number) =>
              setBudget.mutate(
                { categoryId: editing.categoryId, month, amount: value },
                { onSuccess: close },
              );
            return (
              <View style={styles.sheet}>
                <TextField
                  value={digits === '' ? '' : formatWon(amount)}
                  onChangeText={(text) =>
                    setDigits(
                      text
                        .replace(/\D/g, '')
                        .replace(/^0+(?=\d)/, '')
                        .slice(0, 13),
                    )
                  }
                  placeholder="0"
                  keyboardType="numeric"
                  suffix="원"
                  autoFocus
                  editable={!setBudget.isPending}
                />
                {/* 안내: 느낌표 아이콘 + 작은 글씨 */}
                <View style={styles.infoRow}>
                  <SymbolView
                    name={{ ios: 'exclamationmark.circle', android: 'error', web: 'error' }}
                    size={14}
                    tintColor={theme.textSecondary}
                  />
                  <ThemedText themeColor="textSecondary" style={styles.infoText}>
                    {monthName}부터 매달 같은 예산이 적용됩니다.
                  </ThemedText>
                </View>
                {setBudget.error && (
                  <ThemedText style={[styles.error, { color: theme.expense }]}>
                    {setBudget.error.message}
                  </ThemedText>
                )}
                <Button
                  label={setBudget.isPending ? '저장 중…' : '저장'}
                  disabled={setBudget.isPending || amount <= 0}
                  onPress={() => save(amount)}
                />
                {editing.current !== null && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={setBudget.isPending}
                    onPress={() => save(0)}
                    style={styles.removeButton}>
                    <ThemedText style={[styles.removeText, { color: theme.expense }]}>
                      예산 없애기
                    </ThemedText>
                  </Pressable>
                )}
              </View>
            );
          }}
        </BottomSheet>
      )}

      <MonthPicker
        visible={pickingMonth}
        value={month}
        onSelect={(m) => setMonth(new Date(m.getFullYear(), m.getMonth(), 1))}
        onClose={() => setPickingMonth(false)}
      />

      <HouseholdPicker
        visible={picking}
        userId={userId}
        current={household}
        households={households}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingBottom: 32,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 8,
  },
  pageTitle: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: 600,
  },
  householdButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 1,
  },
  householdName: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 600,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SIDE,
    gap: 14,
    paddingTop: 7,
    paddingBottom: 10,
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
  totalCard: {
    marginHorizontal: SIDE,
    marginTop: 4,
    marginBottom: 16,
    padding: 16,
    borderRadius: 14,
    gap: 8,
  },
  totalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 13,
    lineHeight: 18,
  },
  editText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 600,
  },
  noBudget: {
    fontSize: 14,
    lineHeight: 20,
    paddingVertical: 4,
  },
  totalAmount: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: 600,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 5,
  },
  totalFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footText: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  footStrong: {
    fontWeight: 600,
  },
  band: {
    height: 10,
  },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
    paddingTop: 16,
    paddingBottom: 4,
  },
  sectionTitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  overNote: {
    marginHorizontal: SIDE,
    marginTop: 6,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 4,
  },
  overText: {
    fontSize: 13,
    lineHeight: 18,
  },
  overAction: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 600,
    textDecorationLine: 'underline',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: SIDE - RowInset,
    paddingRight: SIDE - RowInset,
    paddingVertical: 12,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  itemBody: {
    flex: 1,
    gap: 6,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    flexShrink: 1,
    fontSize: 14.5,
    lineHeight: 20.5,
    fontWeight: 500,
  },
  itemRight: {
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  itemTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  itemSub: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    textAlign: 'center',
    fontSize: 14,
    paddingVertical: 24,
  },
  error: {
    textAlign: 'center',
    paddingTop: 12,
  },
  sheet: {
    gap: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  infoText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  removeButton: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  removeText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 600,
  },
});
