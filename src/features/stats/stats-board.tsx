import { SymbolView } from 'expo-symbols';
import { Fragment, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { RowInset, RowRadius } from '@/constants/theme';
import { Chip, ChipRow } from '@/components/ui/form';
import { ThemedText } from '@/components/themed-text';
import { type Household, memberName, useMembers } from '@/features/household/api';
import { HouseholdPicker } from '@/features/household/household-picker';
import { type StatRow, useStatRows } from '@/features/stats/api';
import { CategoryDetail } from '@/features/stats/category-detail';
import { type Kind, splitCategory, useCategories } from '@/features/transactions/api';
import { CategoryIcon } from '@/features/transactions/category-icon';
import { MonthPicker } from '@/features/transactions/month-picker';
import { useTheme } from '@/hooks/use-theme';
import { addMonths, formatWon } from '@/lib/format';

/** 월별 추이 그래프에 보여줄 달 수 (고른 달까지) */
/**
 * 분류별 그래프 색. 큰 순서대로 하나씩 써서 막대와 아래 줄의 색이 서로 다르고 딱 맞는다.
 * 9번째부터는 회색.
 */
const CHART_COLORS = [
  '#3D6FD8',
  '#E07A1F',
  '#2E9C72',
  '#7B5CD6',
  '#D0478A',
  '#2A8FA6',
  '#B9861A',
  '#D4513D',
];
const REST_COLOR = '#9AA0A6';
function chartColor(rank: number) {
  return CHART_COLORS[rank] ?? REST_COLOR;
}

/** 분류가 없는 내역을 묶는 이름 */
const NO_CATEGORY = '미분류';

type Tab = 'category' | 'monthly' | 'person';
const TABS: { key: Tab; label: string }[] = [
  { key: 'category', label: '분류별' },
  { key: 'monthly', label: '월별' },
  { key: 'person', label: '멤버별' },
];

/** "YYYY-MM" (내역 날짜 앞부분과 비교용) */
function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** 대분류마다 합계. 큰 순서로 (소분류는 분류 상세 화면에서 본다). */
function groupByCategory(rows: StatRow[], categories: Parameters<typeof splitCategory>[0]) {
  const groups = new Map<string, number>();
  for (const r of rows) {
    const name = splitCategory(categories, r.category_id).main ?? NO_CATEGORY;
    groups.set(name, (groups.get(name) ?? 0) + r.amount);
  }
  return [...groups.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/** 통계 탭: 제목 줄 → 월 → 지출/수입 → 분류별 → 월별 추이 → 멤버별. */
export function StatsBoard({
  household,
  households,
  userId,
}: {
  household: Household;
  households: Household[];
  userId: string;
}) {
  const theme = useTheme();
  const [month, setMonth] = useState(() => new Date());
  const [kind, setKind] = useState<Kind>('expense');
  const [tab, setTab] = useState<Tab>('category');
  const [picking, setPicking] = useState(false);
  const [pickingMonth, setPickingMonth] = useState(false);

  // 고른 달이 속한 해 1월~12월 내역을 한 번에 받는다 (분류별·멤버별은 그중 고른 달만 쓴다)
  const year = month.getFullYear();
  const now = new Date();
  const stats = useStatRows(household.id, new Date(year, 11, 1), 12);
  const categories = useCategories(household.id);
  const members = useMembers(household.id);

  const all = stats.data ?? [];
  const key = monthKey(month);
  const rows = all.filter((r) => r.kind === kind && r.occurred_on.startsWith(key));
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const kindLabel = kind === 'expense' ? '지출' : '수입';
  const kindColor = kind === 'expense' ? theme.expense : theme.income;

  const byCategory = groupByCategory(rows, categories.data);
  /** 대분류 이름 → id */
  const mainIdOf = (name: string) =>
    categories.data?.find((c) => c.name === name && c.kind === kind && !c.parent_id)?.id ?? null;
  /** 눌러서 연 분류 상세 (그 분류의 내역) */
  const [detail, setDetail] = useState<{ id: string; name: string; color: string } | null>(null);

  const people = new Map<string, number>();
  for (const r of rows) people.set(r.created_by, (people.get(r.created_by) ?? 0) + r.amount);
  const byPerson = [...people.entries()]
    .map(([id, amount]) => ({ id, name: memberName(members.data, id) || '알 수 없음', amount }))
    .sort((a, b) => b.amount - a.amount);

  // 월별 탭: 그해 1월부터 (올해면 이번 달까지) 달마다 수입·지출
  const lastMonth = year === now.getFullYear() ? now.getMonth() : 11;
  const trend = Array.from({ length: lastMonth + 1 }, (_, i) => {
    const m = new Date(year, i, 1);
    const k = monthKey(m);
    let income = 0;
    let expense = 0;
    for (const r of all) {
      if (!r.occurred_on.startsWith(k)) continue;
      if (r.kind === 'income') income += r.amount;
      else expense += r.amount;
    }
    return { month: m, key: k, income, expense };
  });
  const trendMax = Math.max(1, ...trend.map((t) => Math.max(t.income, t.expense)));

  // 월별 탭에서는 ‹ › 가 한 해씩 넘긴다 (같은 달로, 앞으로 넘어가면 이번 달까지만)
  const turnMonth = (delta: number) => {
    setMonth((m) => {
      const next = addMonths(m, tab === 'monthly' ? delta * 12 : delta);
      const cap = new Date(now.getFullYear(), now.getMonth(), 1);
      return tab === 'monthly' && next > cap ? cap : next;
    });
  };
  const yearIncome = trend.reduce((s, t) => s + t.income, 0);
  const yearExpense = trend.reduce((s, t) => s + t.expense, 0);

  const error = stats.error ?? categories.error;

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 제목 줄: 가계부·자산 탭과 같은 모양 */}
        <View style={styles.titleRow}>
          <ThemedText style={styles.pageTitle}>통계</ThemedText>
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

        {/* ‹ 월 › : 가계부 탭과 같은 것 */}
        <View style={styles.monthRow}>
          <Pressable
            accessibilityLabel={tab === 'monthly' ? '이전 해' : '이전 달'}
            hitSlop={10}
            onPress={() => turnMonth(-1)}>
            <ThemedText style={styles.arrow}>‹</ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${month.getFullYear()}년 ${month.getMonth() + 1}월, 월 고르기`}
            hitSlop={8}
            onPress={() => setPickingMonth(true)}>
            {/* 월별 탭은 한 해 단위라 연도만 */}
            <ThemedText style={styles.monthLabel}>
              {year}년{tab === 'monthly' ? '' : ` ${month.getMonth() + 1}월`}
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityLabel={tab === 'monthly' ? '다음 해' : '다음 달'}
            hitSlop={10}
            onPress={() => turnMonth(1)}>
            <ThemedText style={styles.arrow}>›</ThemedText>
          </Pressable>
        </View>

        {/* 분류별 | 월별 | 멤버별 탭. 고른 탭에 파란 밑줄 */}
        <View style={[styles.tabs, { borderColor: theme.backgroundElement }]}>
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setTab(t.key)}
                style={[styles.tab, on && { borderColor: theme.primary }]}>
                <ThemedText
                  themeColor={on ? 'text' : 'textSecondary'}
                  style={[styles.tabText, on && styles.tabTextOn]}>
                  {t.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        {/* 지출 | 수입 (월별 탭은 둘 다 보여서 없다) */}
        {tab !== 'monthly' && (
          <View style={styles.kindRow}>
            <ChipRow>
              <Chip label="지출" selected={kind === 'expense'} onPress={() => setKind('expense')} />
              <Chip label="수입" selected={kind === 'income'} onPress={() => setKind('income')} />
            </ChipRow>
          </View>
        )}

        {tab === 'category' && (
          <>
            {/* ── 분류별: 합계와 분류마다 몫만큼 색을 나눠 칠한 한 줄 막대 ── */}
            <View style={styles.section}>
              <ThemedText themeColor="textSecondary" style={styles.sectionTitle}>
                분류별 {kindLabel}
              </ThemedText>
              <ThemedText style={[styles.total, { color: kindColor }]}>
                {formatWon(total)}원
              </ThemedText>
              {total > 0 && (
                <View style={[styles.stackBar, { backgroundColor: theme.backgroundElement }]}>
                  {byCategory.map((c, i) => (
                    <View key={c.name} style={{ flex: c.amount, backgroundColor: chartColor(i) }} />
                  ))}
                </View>
              )}
            </View>
            <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />

            {/* 분류마다 한 줄. 누르면 분류 상세(그 분류 내역) */}
            {byCategory.map((c, i) => {
              const mainId = mainIdOf(c.name);
              return (
                <Fragment key={c.name}>
                  <Pressable
                    disabled={!mainId}
                    accessibilityRole={mainId ? 'button' : undefined}
                    accessibilityLabel={`${c.name} ${formatWon(c.amount)}원, 내역 보기`}
                    onPress={() =>
                      mainId && setDetail({ id: mainId, name: c.name, color: chartColor(i) })
                    }
                    style={({ pressed }) => [
                      styles.item,
                      pressed && { backgroundColor: theme.backgroundElement },
                    ]}>
                    <CategoryIcon name={c.name} size={42} color={chartColor(i)} />
                    <View style={styles.itemName}>
                      <ThemedText numberOfLines={1} style={styles.itemTitle}>
                        {c.name}
                      </ThemedText>
                      <ThemedText themeColor="textSecondary" style={styles.percent}>
                        {percent(c.amount, total)}%
                      </ThemedText>
                    </View>
                    <ThemedText style={styles.itemAmount}>{formatWon(c.amount)}원</ThemedText>
                    {mainId && (
                      <SymbolView
                        name={{
                          ios: 'chevron.right',
                          android: 'chevron_right',
                          web: 'chevron_right',
                        }}
                        size={18}
                        tintColor={theme.textSecondary}
                        style={styles.chevron}
                      />
                    )}
                  </Pressable>
                </Fragment>
              );
            })}

            {total === 0 && (
              <ThemedText themeColor="textSecondary" style={styles.empty}>
                {stats.isPending ? '불러오는 중…' : `이번 달 ${kindLabel} 내역이 없어요`}
              </ThemedText>
            )}
          </>
        )}

        {tab === 'monthly' && (
          <>
            {/* 최근 6개월 막대. 고른 달만 진하게, 누르면 그 달로 */}
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <ThemedText themeColor="textSecondary" style={styles.sectionTitle}>
                  {year}년
                </ThemedText>
                <View style={styles.legend}>
                  <View style={[styles.dot, { backgroundColor: theme.income }]} />
                  <ThemedText themeColor="textSecondary" style={styles.legendText}>
                    수입
                  </ThemedText>
                  <View style={[styles.dot, { backgroundColor: theme.expense }]} />
                  <ThemedText themeColor="textSecondary" style={styles.legendText}>
                    지출
                  </ThemedText>
                </View>
              </View>

              <View style={[styles.chart, { borderColor: theme.backgroundElement }]}>
                {trend.map((t) => {
                  const picked = t.key === key;
                  return (
                    <Pressable
                      key={t.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.month.getMonth() + 1}월, 수입 ${formatWon(t.income)}원, 지출 ${formatWon(t.expense)}원`}
                      accessibilityState={{ selected: picked }}
                      onPress={() => setMonth(t.month)}
                      style={styles.chartCol}>
                      <View style={styles.bars}>
                        {[
                          { v: t.income, c: theme.income },
                          { v: t.expense, c: theme.expense },
                        ].map((b, n) => (
                          <View
                            key={n}
                            style={[
                              styles.bar,
                              {
                                // 0원이어도 바닥에 얇게 보이게
                                height: b.v > 0 ? `${Math.max(3, (b.v / trendMax) * 100)}%` : 0,
                                backgroundColor: b.c,
                                opacity: picked ? 1 : 0.3,
                              },
                            ]}
                          />
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.chartLabels}>
                {trend.map((t) => (
                  <ThemedText
                    key={t.key}
                    themeColor={t.key === key ? 'text' : 'textSecondary'}
                    style={[styles.chartLabel, t.key === key && styles.chartLabelOn]}>
                    {t.month.getMonth() + 1}월
                  </ThemedText>
                ))}
              </View>
            </View>
            <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />

            {/* 그해 합계 */}
            <View style={styles.monthItem}>
              <ThemedText style={[styles.monthItemLabel, styles.chartLabelOn]}>합계</ThemedText>
              <View style={styles.monthItemNumbers}>
                <ThemedText style={[styles.monthItemValue, { color: theme.incomeMuted }]}>
                  {yearIncome > 0 ? `+${formatWon(yearIncome)}` : ''}
                </ThemedText>
                <ThemedText style={[styles.monthItemValue, { color: theme.expenseMuted }]}>
                  {yearExpense > 0 ? `-${formatWon(yearExpense)}` : ''}
                </ThemedText>
                <ThemedText
                  style={[styles.monthItemValue, styles.monthItemNet, styles.chartLabelOn]}>
                  {yearIncome - yearExpense < 0 ? '-' : ''}
                  {formatWon(Math.abs(yearIncome - yearExpense))}원
                </ThemedText>
              </View>
            </View>
            <View style={[styles.listLine, { backgroundColor: theme.backgroundElement }]} />

            {/* 달별 숫자 목록 (최근 달이 위). 누르면 그 달로 */}
            {[...trend].reverse().map((t) => {
              const picked = t.key === key;
              const net = t.income - t.expense;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setMonth(t.month)}
                  style={({ pressed }) => [
                    styles.monthItem,
                    (pressed || picked) && { backgroundColor: theme.backgroundSubtle },
                  ]}>
                  <ThemedText
                    themeColor={picked ? 'text' : 'textSecondary'}
                    style={[styles.monthItemLabel, picked && styles.chartLabelOn]}>
                    {t.month.getMonth() + 1}월
                  </ThemedText>
                  <View style={styles.monthItemNumbers}>
                    {/* 칸 너비를 고정해 달마다 숫자 자리가 맞게. 0원은 비운다 */}
                    <ThemedText style={[styles.monthItemValue, { color: theme.incomeMuted }]}>
                      {t.income > 0 ? `+${formatWon(t.income)}` : ''}
                    </ThemedText>
                    <ThemedText style={[styles.monthItemValue, { color: theme.expenseMuted }]}>
                      {t.expense > 0 ? `-${formatWon(t.expense)}` : ''}
                    </ThemedText>
                    <ThemedText style={[styles.monthItemValue, styles.monthItemNet]}>
                      {net < 0 ? '-' : ''}
                      {formatWon(Math.abs(net))}원
                    </ThemedText>
                  </View>
                </Pressable>
              );
            })}
          </>
        )}

        {tab === 'person' && (
          <>
            {/* 사람마다 금액과 비율 막대 (적은 사람 기준) */}
            <View style={styles.section}>
              <ThemedText themeColor="textSecondary" style={styles.sectionTitle}>
                멤버별 {kindLabel}
              </ThemedText>
              <ThemedText style={[styles.total, { color: kindColor }]}>
                {formatWon(total)}원
              </ThemedText>
            </View>
            <View style={[styles.band, { backgroundColor: theme.backgroundElement }]} />
            {byPerson.map((p) => (
              <View key={p.id} style={styles.person}>
                <View style={styles.personTop}>
                  <ThemedText numberOfLines={1} style={styles.personName}>
                    {p.name}
                  </ThemedText>
                  <ThemedText themeColor="textSecondary" style={styles.percent}>
                    {percent(p.amount, total)}%
                  </ThemedText>
                  <View style={styles.flex} />
                  <ThemedText style={styles.itemAmount}>{formatWon(p.amount)}원</ThemedText>
                </View>
                <View style={[styles.personTrack, { backgroundColor: theme.backgroundElement }]}>
                  <View
                    style={[
                      styles.personFill,
                      { width: `${percent(p.amount, total)}%`, backgroundColor: kindColor },
                    ]}
                  />
                </View>
              </View>
            ))}
            {byPerson.length === 0 && (
              <ThemedText themeColor="textSecondary" style={styles.empty}>
                {stats.isPending ? '불러오는 중…' : `이번 달 ${kindLabel} 내역이 없어요`}
              </ThemedText>
            )}
          </>
        )}

        {error && <ThemedText style={styles.error}>{error.message}</ThemedText>}
      </ScrollView>

      {/* 분류 상세: 그 분류 내역. ← 로 닫으면 통계 그대로 */}
      <Modal visible={detail !== null} animationType="slide" onRequestClose={() => setDetail(null)}>
        {detail && (
          <CategoryDetail
            householdId={household.id}
            userId={userId}
            categoryId={detail.id}
            categoryName={detail.name}
            kind={kind}
            initialMonth={month}
            color={detail.color}
            onClose={() => setDetail(null)}
          />
        )}
      </Modal>

      <MonthPicker
        visible={pickingMonth}
        value={month}
        onSelect={(m) => {
          setMonth(m);
        }}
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

/** 가계부 화면과 같은 좌우 여백 */
const SIDE = 17;
const CHART_HEIGHT = 150;

// 크기·여백은 가계부 탭(ledger.tsx)·자산 탭과 맞춘다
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
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: SIDE,
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderColor: 'transparent',
    marginBottom: -1,
  },
  tabText: {
    fontSize: 15,
    lineHeight: 21,
  },
  tabTextOn: {
    fontWeight: 600,
  },
  kindRow: {
    paddingHorizontal: SIDE,
    paddingTop: 14,
  },
  total: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: 600,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  band: {
    height: 10,
    marginBottom: 4,
  },
  bandGap: {
    marginTop: 14,
  },
  section: {
    paddingHorizontal: SIDE,
    paddingTop: 16,
    paddingBottom: 18,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  stackBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    marginTop: 14,
    gap: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: SIDE - RowInset,
    paddingRight: SIDE - 4 - RowInset,
    paddingVertical: 13,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  itemName: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  itemTitle: {
    flexShrink: 1,
    fontSize: 14.5,
    lineHeight: 20.5,
    fontWeight: 500,
  },
  percent: {
    fontSize: 12.5,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  itemAmount: {
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  chevron: {
    marginLeft: 1,
    marginRight: 0,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 6,
  },
  legendText: {
    fontSize: 12,
    lineHeight: 16,
  },
  chart: {
    flexDirection: 'row',
    height: CHART_HEIGHT,
    marginTop: 18,
    borderBottomWidth: 1,
  },
  chartCol: {
    flex: 1,
  },
  bars: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 3,
  },
  bar: {
    width: 8,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  chartLabels: {
    flexDirection: 'row',
    paddingTop: 6,
  },
  chartLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 17,
  },
  chartLabelOn: {
    fontWeight: 600,
  },
  listLine: {
    height: 1,
    marginHorizontal: SIDE,
  },
  monthItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SIDE - RowInset,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
    paddingVertical: 13,
  },
  monthItemLabel: {
    width: 58,
    fontSize: 14,
    lineHeight: 20,
  },
  monthItemNumbers: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  monthItemValue: {
    width: 82,
    textAlign: 'right',
    fontSize: 13,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  monthItemNet: {
    width: 100,
    textAlign: 'right',
    fontSize: 14,
  },
  person: {
    gap: 8,
    paddingHorizontal: SIDE,
    paddingVertical: 10,
  },
  personTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  personName: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: 500,
  },
  personTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  personFill: {
    height: '100%',
    borderRadius: 4,
  },
  empty: {
    textAlign: 'center',
    fontSize: 14,
    paddingVertical: 24,
  },
  error: {
    textAlign: 'center',
    color: '#D93025',
    paddingTop: 12,
  },
});
