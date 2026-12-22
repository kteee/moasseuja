import { SymbolView } from 'expo-symbols';
import lightWeight from 'expo-symbols/androidWeights/light';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText } from '@/components/themed-text';
import { Fab } from '@/components/ui/fab';
import { Spacing, RowInset, RowRadius } from '@/constants/theme';
import { useAssets } from '@/features/assets/api';
import { type Household, memberName, useMembers } from '@/features/household/api';
import { AddTransaction } from '@/features/transactions/add-transaction';
import { CategoryIcon } from '@/features/transactions/category-icon';
import { FilterSheet } from '@/features/transactions/filter-sheet';
import { MonthCalendar } from '@/features/transactions/month-calendar';
import { MonthPicker } from '@/features/transactions/month-picker';
import { HouseholdPicker } from '@/features/household/household-picker';
import { SubScreen } from '@/features/settings/menu-parts';
import {
  splitCategory,
  type Transaction,
  useCategories,
  useDeleteTransaction,
  useMonthTransactions,
  usePendingTransactions,
} from '@/features/transactions/api';
import { useTheme } from '@/hooks/use-theme';
import { addMonths, formatShortDate, formatWon, parseDateString, toDateString } from '@/lib/format';

type Filter = 'all' | Transaction['kind'];

/** 가계부 홈: 위에 월과 요약, 거르기 버튼, 아래에 날짜별 회색 띠와 한 줄짜리 내역. */
export function Ledger({
  household,
  households,
  userId,
}: {
  household: Household;
  households: Household[];
  userId: string;
}) {
  const [picking, setPicking] = useState(false);
  const [pickingMonth, setPickingMonth] = useState(false);
  const [month, setMonth] = useState(() => new Date());
  /** 목록(daily): 날짜별 목록 / 달력: 달력 보기 (내용은 아직 없다) */
  const [view, setView] = useState<'daily' | 'calendar'>('daily');
  /** 달력 보기에서 누른 날 "YYYY-MM-DD" */
  const [dayPick, setDayPick] = useState<string | null>(null);
  /** 알림 내역(카드·은행 알림으로 들어온 것) 창을 열었는지 */
  const [showPending, setShowPending] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  /** 등록자 거르기: 구성원 user_id, null 이면 모두 */
  const [author, setAuthor] = useState<string | null>(null);
  /** 분류 거르기: 분류 id (대분류면 그 아래 소분류까지), null 이면 모두 */
  const [category, setCategory] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const transactions = useMonthTransactions(household.id, month);
  const remove = useDeleteTransaction(household.id);
  const pending = usePendingTransactions(household.id).data ?? [];
  const members = useMembers(household.id);
  const assets = useAssets(household.id);
  const assetName = (id: string | null) =>
    id ? (assets.data?.find((a) => a.id === id)?.name ?? null) : null;
  const categories = useCategories(household.id).data;
  const theme = useTheme();

  const rows = transactions.data ?? [];

  function confirmDelete(t: Transaction) {
    Alert.alert(
      '이 내역을 삭제할까요?',
      `${formatShortDate(t.occurred_on)}  ${t.merchant ?? t.category_name ?? ''}  ${formatWon(t.amount)}원`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () => remove.mutate(t.id),
        },
      ],
    );
  }

  const parentOf = (id: string | null) => categories?.find((c) => c.id === id)?.parent_id ?? null;
  const shown = rows.filter(
    (t) =>
      (filter === 'all' || t.kind === filter) &&
      (author === null || t.created_by === author) &&
      (category === null || t.category_id === category || parentOf(t.category_id) === category),
  );
  // 요약 카드도 필터를 따른다 (식비만 걸면 지출이 식비 합계가 된다)
  const filtered = filter !== 'all' || author !== null || category !== null;
  const income = shown.filter((t) => t.kind === 'income').reduce((sum, t) => sum + t.amount, 0);
  const expense = shown.filter((t) => t.kind === 'expense').reduce((sum, t) => sum + t.amount, 0);
  const balance = income - expense;
  const resetFilters = () => {
    setFilter('all');
    setAuthor(null);
    setCategory(null);
  };
  // 분류 필터 칸: 구분이 수입/지출이면 "수입 분류"/"지출 분류" 한 칸, 전체면 "지출 분류"·"수입 분류" 두 칸, 이체면 없음
  const pickedKind = categories?.find((c) => c.id === category)?.kind ?? null;
  const categoryGroup = (kind: 'income' | 'expense', title: string) => {
    return {
      title,
      options: [
        { value: null, label: '전체' },
        ...(categories ?? [])
          .filter((c) => !c.parent_id && c.kind === kind)
          .map((c) => ({ value: c.id, label: c.name })),
      ],
      // 다른 칸의 분류를 골랐으면 이 칸은 아무것도 안 골린 것으로 ('' 는 어떤 칩과도 안 맞는다)
      value: category === null || pickedKind === kind ? category : '',
      onChange: (v: string | null) => setCategory(v),
    };
  };
  const categoryGroups =
    filter === 'transfer'
      ? []
      : filter === 'all'
        ? [categoryGroup('expense', '지출 분류'), categoryGroup('income', '수입 분류')]
        : [categoryGroup(filter, filter === 'income' ? '수입 분류' : '지출 분류')];

  /** 내역 한 줄 (목록 보기와 달력 보기가 같이 쓴다) */
  const renderItem = (t: Transaction) => (
    <Item
      key={t.id}
      category={
        t.kind === 'transfer'
          ? '이체'
          : (splitCategory(categories, t.category_id).main ?? t.category_name ?? '-')
      }
      subCategory={t.kind === 'transfer' ? null : splitCategory(categories, t.category_id).sub}
      // 이체는 분류 대신 "보낸 자산 → 받은 자산"
      sub={
        t.kind === 'transfer' && t.asset_id
          ? `${assetName(t.asset_id) ?? '?'} → ${assetName(t.to_asset_id) ?? '?'}`
          : undefined
      }
      title={t.merchant ?? t.memo}
      name={memberName(members.data, t.created_by)}
      asset={t.kind === 'transfer' ? null : assetName(t.asset_id)}
      transaction={t}
      onPress={() => setEditing(t)}
      onLongPress={() => confirmDelete(t)}
    />
  );

  // 달력 보기에서 고른 날. 다른 달이면 오늘(이번 달일 때) 또는 1일을 쓴다
  const monthPrefix = toDateString(month).slice(0, 7);
  const todayString = toDateString(new Date());
  const pickedDay =
    dayPick && dayPick.startsWith(monthPrefix)
      ? dayPick
      : todayString.startsWith(monthPrefix)
        ? todayString
        : `${monthPrefix}-01`;
  const dayRows = shown.filter((t) => t.occurred_on === pickedDay);

  // 달을 넘길 때 페이지 전체가 옆으로 넘어가고, 새 달 페이지가 반대쪽에서 들어온다.
  // 손가락 추적과 움직임은 모두 화면 쪽(UI 스레드)에서 돌아서 JS 가 바빠도 끊기지 않는다.
  const { width } = useWindowDimensions();
  /** 페이지가 가로로 밀린 거리 */
  const slide = useSharedValue(0);
  /** 넘어가는 중에는 새 손짓·버튼을 받지 않는다 */
  const busy = useSharedValue(false);
  /** 새 달을 그린 뒤 들어올 방향 (1: 오른쪽에서, -1: 왼쪽에서) */
  const entering = useRef<0 | 1 | -1>(0);
  const pageStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slide.get() }] }));

  // 옆 달 내역을 미리 받아둬서, 넘겼을 때 "불러오는 중"이 번쩍이지 않게 한다
  useMonthTransactions(household.id, addMonths(month, -1));
  useMonthTransactions(household.id, addMonths(month, 1));

  /** 밀려나간 뒤 JS 에서 달을 바꾼다. 들어오는 움직임은 새 달이 그려진 다음(아래 effect)에 시작한다. */
  function finishTurn(step: 1 | -1) {
    entering.current = step;
    setMonth((m) => addMonths(m, step));
  }

  /** step 1 이면 다음 달(왼쪽으로 밀려남), -1 이면 이전 달 */
  function slideOut(step: 1 | -1) {
    'worklet';
    busy.set(true);
    slide.set(
      withTiming(-step * width, { duration: 120, easing: Easing.in(Easing.quad) }, (done) => {
        'worklet';
        if (done) scheduleOnRN(finishTurn, step);
        else busy.set(false);
      }),
    );
  }

  useEffect(() => {
    const step = entering.current;
    if (step === 0) return;
    entering.current = 0;
    slide.set(step * width);
    slide.set(
      withTiming(0, { duration: 170, easing: Easing.out(Easing.cubic) }, () => {
        'worklet';
        busy.set(false);
      }),
    );
  }, [month, slide, busy, width]);

  function turnMonth(step: 1 | -1) {
    if (!busy.get()) slideOut(step);
  }

  // 좌우로 밀면 달을 넘긴다. 가로로 20 이상 움직여야 잡고, 세로로 먼저 15 움직이면 스크롤에 양보한다.
  // 미는 동안 페이지가 손가락을 그대로 따라오고, 덜 밀고 놓으면 제자리로 돌아간다.
  const pan = usePanGesture({
    activeOffsetX: [-20, 20],
    failOffsetY: [-15, 15],
    onUpdate: (e) => {
      'worklet';
      if (!busy.get()) slide.set(e.translationX);
    },
    onDeactivate: (e) => {
      'worklet';
      if (busy.get()) return;
      const far = Math.abs(e.translationX) > width * 0.25 || Math.abs(e.velocityX) > 600;
      if (far) slideOut(e.translationX < 0 ? 1 : -1);
      else slide.set(withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) }));
    },
  });

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <GestureDetector gesture={pan}>
        {/* 손짓은 움직이지 않는 겉 상자가 받고, 그 안의 페이지가 통째로 옆으로 밀린다 */}
        <View style={styles.flex}>
          <Animated.View style={[styles.flex, pageStyle]}>
            <ScrollView
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
              // 두 번째 자식(거르기·일별/달력 줄)은 스크롤해도 맨 위에 붙어 있는다
            >
              {/* 위쪽: 가계부 이름 줄과 월·요약. 아래는 회색 띠 */}
              <View style={[styles.top, { borderColor: theme.backgroundElement }]}>
                {/* 맨 위 줄: 왼쪽 탭 제목 "가계부", 오른쪽 가계부 이름(누르면 바꾸기) */}
                <View style={styles.titleRow}>
                  <ThemedText style={styles.pageTitle}>가계부</ThemedText>
                  {/* 누르면 가계부를 바꾸는 시트가 올라온다 */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`가계부 변경, 지금 ${household.name}`}
                    hitSlop={8}
                    onPress={() => setPicking(true)}
                    style={styles.householdButton}>
                    <ThemedText
                      numberOfLines={1}
                      themeColor="textSecondary"
                      style={styles.householdName}>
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

                <View style={[styles.topCard, { backgroundColor: theme.surface }]}>
                  {/* ‹ 월 › (월 글씨는 자산 탭 "자산" 제목과 같은 크기) */}
                  <View style={styles.monthRow}>
                    <Pressable
                      accessibilityLabel="이전 달"
                      hitSlop={10}
                      onPress={() => turnMonth(-1)}>
                      <ThemedText style={styles.arrow}>‹</ThemedText>
                    </Pressable>
                    {/* 누르면 월을 직접 고르는 시트가 올라온다 */}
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
                      onPress={() => turnMonth(1)}>
                      <ThemedText style={styles.arrow}>›</ThemedText>
                    </Pressable>
                    {/* 오른쪽 끝: 필터와 알림 내역 */}
                    <View style={styles.flex} />
                    <View style={styles.monthIcons}>
                      {/* 보기 바꾸기: 목록일 땐 달력 아이콘, 달력일 땐 목록 아이콘 */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={view === 'calendar' ? '목록으로 보기' : '달력으로 보기'}
                        hitSlop={8}
                        style={styles.viewButton}
                        onPress={() => setView(view === 'calendar' ? 'daily' : 'calendar')}>
                        {view === 'calendar' ? (
                          // 목록: 점 달린 목록 (B2)
                          <SymbolView
                            name={{
                              ios: 'list.bullet',
                              android: 'format_list_bulleted',
                              web: 'format_list_bulleted',
                            }}
                            size={21}
                            weight={ICON_WEIGHT}
                            tintColor={theme.textSoft}
                          />
                        ) : (
                          // 달력: 네모 + 윗줄 (더듬이 없음)
                          <View style={[styles.calIcon, { borderColor: theme.textSoft }]}>
                            <View
                              style={[styles.calIconBar, { backgroundColor: theme.textSoft }]}
                            />
                          </View>
                        )}
                      </Pressable>
                      {/* 필터 아이콘: 누르면 아래에서 구분·등록자 시트가 올라온다. 오른쪽은 알림 내역 */}
                      <FilterSheet
                        active={filtered}
                        onReset={resetFilters}
                        groups={[
                          {
                            title: '구분',
                            options: FILTERS,
                            value: filter,
                            onChange: (v: Filter) => {
                              setFilter(v);
                              // 구분을 바꾸면 다른 구분의 분류 필터는 풀어 준다 (이체는 분류가 없다)
                              const c = categories?.find((x) => x.id === category);
                              if (c && c.kind !== v) setCategory(null);
                            },
                          },
                          ...categoryGroups,
                          {
                            title: '등록자',
                            options: [
                              { value: null, label: '전체' },
                              ...(members.data ?? []).map((m) => ({
                                value: m.user_id,
                                label: memberName(members.data, m.user_id),
                              })),
                            ],
                            value: author,
                            onChange: setAuthor,
                          },
                        ]}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`알림 내역 ${pending.length}건`}
                        hitSlop={8}
                        style={styles.pendingButton}
                        onPress={() => setShowPending(true)}>
                        <SymbolView
                          name={{ ios: 'envelope', android: 'mail', web: 'mail' }}
                          size={22.5}
                          weight={ICON_WEIGHT}
                          tintColor={theme.textSoft}
                        />
                        {pending.length > 0 && (
                          <View style={[styles.badge, { backgroundColor: theme.expense }]}>
                            <ThemedText style={[styles.badgeText, { color: '#ffffff' }]}>
                              {pending.length > 99 ? '99+' : pending.length}
                            </ThemedText>
                          </View>
                        )}
                      </Pressable>
                    </View>
                  </View>

                  {/* 요약: 연회색 네모 세 개 (수입 | 지출 | 합계), 화면 너비에 맞춰 나눠 쓴다 */}
                  <View style={styles.summaryRow}>
                    {[
                      { label: '수입', value: `${formatWon(income)}원`, color: theme.income },
                      { label: '지출', value: `${formatWon(expense)}원`, color: theme.expense },
                      {
                        label: '합계',
                        value: `${balance < 0 ? '-' : ''}${formatWon(Math.abs(balance))}원`,
                        color: theme.text,
                      },
                    ].map((box) => (
                      <View
                        key={box.label}
                        style={[styles.summaryBox, { backgroundColor: theme.backgroundSubtle }]}>
                        <ThemedText themeColor="textSecondary" style={styles.summaryLabel}>
                          {box.label}
                        </ThemedText>
                        {/* 금액이 길면 칸에 맞게 글씨를 줄인다 */}
                        <ThemedText
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.7}
                          style={[styles.summaryValue, { color: box.color }]}>
                          {box.value}
                        </ThemedText>
                      </View>
                    ))}
                  </View>
                  {/* 필터가 켜져 있으면 요약도 필터 기준이라는 표시. 누르면 필터를 푼다 */}
                  {filtered && (
                    <View style={styles.filterNote}>
                      <ThemedText themeColor="textSecondary" style={styles.filterNoteText}>
                        필터 적용 중
                      </ThemedText>
                      <Pressable accessibilityRole="button" hitSlop={8} onPress={resetFilters}>
                        <ThemedText style={[styles.filterNoteText, { color: theme.primary }]}>
                          필터 해제
                        </ThemedText>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>

              {view === 'calendar' ? (
                <>
                  {/* 달력: 날마다 수입·지출 합계. 누른 날의 내역이 아래에 나온다 */}
                  <MonthCalendar
                    month={month}
                    rows={shown}
                    selected={pickedDay}
                    onSelect={setDayPick}
                  />
                  <View style={[styles.dayBand, { backgroundColor: theme.backgroundElement }]} />
                  <DayHeader
                    title={dayTitle(pickedDay)}
                    income={dayRows
                      .filter((t) => t.kind === 'income')
                      .reduce((sum, t) => sum + t.amount, 0)}
                    expense={dayRows
                      .filter((t) => t.kind === 'expense')
                      .reduce((sum, t) => sum + t.amount, 0)}
                  />
                  {dayRows.map(renderItem)}
                  {dayRows.length === 0 && (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                      이날은 내역이 없어요
                    </ThemedText>
                  )}
                </>
              ) : (
                <>
                  {shown.map((t, i) => {
                    const firstOfDay = i === 0 || shown[i - 1].occurred_on !== t.occurred_on;
                    const sameDay = firstOfDay
                      ? shown.filter((r) => r.occurred_on === t.occurred_on)
                      : [];
                    const sumOf = (kind: Transaction['kind']) =>
                      sameDay.filter((r) => r.kind === kind).reduce((sum, r) => sum + r.amount, 0);
                    return (
                      <Fragment key={t.id}>
                        {/* 날짜가 바뀌는 곳마다 회색 띠로 나눈다 (맨 위 날짜는 이미 위에 띠가 있다) */}
                        {firstOfDay && i > 0 && (
                          <View
                            style={[styles.dayBand, { backgroundColor: theme.backgroundElement }]}
                          />
                        )}
                        {firstOfDay && (
                          <DayHeader
                            title={dayTitle(t.occurred_on)}
                            income={sumOf('income')}
                            expense={sumOf('expense')}
                          />
                        )}
                        {renderItem(t)}
                      </Fragment>
                    );
                  })}

                  {shown.length === 0 && (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                      {transactions.isPending
                        ? '불러오는 중…'
                        : transactions.isError
                          ? transactions.error.message
                          : rows.length === 0
                            ? '이번 달 내역이 없어요'
                            : '해당하는 내역이 없어요'}
                    </ThemedText>
                  )}
                </>
              )}

              {remove.isError && (
                <ThemedText type="small" style={styles.error}>
                  {remove.error.message}
                </ThemedText>
              )}

              {/* 목록 끝: 흰 여백 대신 회색으로 화면 끝까지 채운다 */}
              <View style={[styles.endFill, { backgroundColor: theme.backgroundElement }]} />
            </ScrollView>
          </Animated.View>
        </View>
      </GestureDetector>

      {/* 알림 내역: 카드·은행 알림으로 들어와 등록을 기다리는 내역. 새 창으로 연다 */}
      <Modal
        visible={showPending}
        animationType="slide"
        onRequestClose={() => setShowPending(false)}>
        <SubScreen title="알림 내역" onClose={() => setShowPending(false)}>
          {/* 안내: 느낌표 아이콘 + 한 줄 */}
          <View style={styles.pendingNote}>
            <SymbolView
              name={{ ios: 'exclamationmark.circle', android: 'error', web: 'error' }}
              size={14}
              tintColor={theme.textSecondary}
            />
            <ThemedText themeColor="textSecondary" style={styles.pendingNoteText}>
              카드·은행 앱 알림으로 들어온 내역입니다.
            </ThemedText>
          </View>

          {pending.map((t) => (
            <Item
              key={t.id}
              category={
                t.kind === 'transfer'
                  ? '이체'
                  : (splitCategory(categories, t.category_id).main ?? '기타')
              }
              sub={formatShortDate(t.occurred_on)}
              title={t.merchant ?? t.memo ?? '카드 알림'}
              name={memberName(members.data, t.created_by)}
              asset={t.kind === 'transfer' ? null : assetName(t.asset_id)}
              transaction={t}
              onPress={() => setEditing(t)}
              onLongPress={() => confirmDelete(t)}
            />
          ))}
          {pending.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
              새로 들어온 알림 내역이 없어요
            </ThemedText>
          )}
        </SubScreen>
      </Modal>

      <MonthPicker
        visible={pickingMonth}
        value={month}
        onSelect={setMonth}
        onClose={() => setPickingMonth(false)}
      />

      <HouseholdPicker
        visible={picking}
        userId={userId}
        current={household}
        households={households}
        onClose={() => setPicking(false)}
      />

      <Fab label="내역 추가" onPress={() => setAdding(true)} />

      <AddTransaction
        visible={adding || editing !== null}
        householdId={household.id}
        userId={userId}
        editing={editing}
        onClose={() => {
          setAdding(false);
          setEditing(null);
        }}
      />
    </View>
  );
}

/** 위쪽 아이콘은 가는 선으로 */
const ICON_WEIGHT = { ios: 'light', android: lightWeight } as const;

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** "2026-12-07" -> "12월 7일 (월)" */
export function dayTitle(dateString: string) {
  const d = parseDateString(dateString);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'income', label: '수입' },
  { value: 'expense', label: '지출' },
  { value: 'transfer', label: '이체' },
];

/** 날짜 줄: 왼쪽에 날짜, 오른쪽에 그날 수입과 지출. 바탕·선 없이 작은 회색 글씨. */
export function DayHeader({
  title,
  income,
  expense,
}: {
  title: string;
  income?: number;
  expense?: number;
}) {
  const theme = useTheme();
  return (
    <View style={styles.dayHeader}>
      <ThemedText themeColor="textSecondary" style={styles.dayTitle}>
        {title}
      </ThemedText>
      {/* 그날 수입은 톤다운 파랑, 지출은 톤다운 빨강 글씨로만 (배경 없이) */}
      {income ? (
        <ThemedText style={[styles.dayTotal, { color: theme.incomeMuted }]}>
          +{formatWon(income)}원
        </ThemedText>
      ) : null}
      {expense ? (
        <ThemedText style={[styles.dayTotal, { color: theme.expenseMuted }]}>
          -{formatWon(expense)}원
        </ThemedText>
      ) : null}
    </View>
  );
}

/**
 * 내역 한 건: 왼쪽에 분류 동그라미, 가운데에 내용과 그 아래 "분류 · 작성자", 오른쪽에 금액.
 * sub 를 주면 아래 줄의 분류 자리에 그것을 쓴다 (확인 필요 목록의 날짜).
 */
export function Item({
  category,
  subCategory = null,
  sub,
  title,
  name,
  asset = null,
  balance,
  transaction: t,
  onPress,
  onLongPress,
}: {
  /** 대분류 이름 (아이콘도 이걸로 고른다) */
  category: string;
  /** 소분류 이름. 있으면 둘째 줄에 "식비 > 외식" 으로 보인다 */
  subCategory?: string | null;
  /** 둘째 줄의 분류 자리를 대신할 글 (확인 필요 화면의 날짜) */
  sub?: string;
  title: string | null;
  name: string;
  /** 쓴 자산 이름. 둘째 줄에 "교통 > 주유·주차 | 국민통장" 으로 붙는다 (이체는 sub 에 따로 보여서 비운다) */
  asset?: string | null;
  /** 자산 상세에서 쓰는 "잔액 …원". 있으면 오른쪽 아래 이름 대신 보인다 */
  balance?: string;
  transaction: Transaction;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const theme = useTheme();
  // 수입 파랑, 지출 빨강, 이체 기본 글씨색
  const color =
    t.kind === 'income' ? theme.income : t.kind === 'expense' ? theme.expense : theme.text;
  // 둘째 줄: "분류   이름" (확인 필요 화면은 "날짜   이름"). 구분 기호 없이 넓은 띄어쓰기로 나눈다.
  // 왼쪽 둘째 줄은 분류(확인 필요 화면은 날짜), 쓴 사람 이름은 오른쪽 금액 아래에 둔다
  const base = sub ?? (subCategory ? `${category} > ${subCategory}` : category);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.item,
        pressed && { backgroundColor: theme.backgroundElement },
      ]}>
      <CategoryIcon name={category} size={42} />
      <View style={styles.itemText}>
        {/* 내용을 안 적은 내역은 분류 이름을 내용 자리에 쓴다 */}
        {/* 내용 옆에 메모를 작은 회색으로 (메모가 내용 자리에 쓰였으면 또 쓰지 않는다) */}
        <ThemedText numberOfLines={1} style={styles.itemTitle}>
          {title || subCategory || category}
          {t.memo && t.memo !== title && (
            <ThemedText themeColor="textSecondary" style={styles.itemMemo}>
              {'  '}
              {t.memo}
            </ThemedText>
          )}
        </ThemedText>
        {/* 분류와 자산 사이는 | 로 나눈다 */}
        <View style={styles.secondLine}>
          <ThemedText
            numberOfLines={1}
            themeColor="textSecondary"
            style={[styles.itemName, styles.shrink]}>
            {base}
          </ThemedText>
          {asset && (
            <>
              <ThemedText themeColor="textSecondary" style={styles.itemName}>
                |
              </ThemedText>
              <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.itemName}>
                {asset}
              </ThemedText>
            </>
          )}
        </View>
      </View>
      <View style={styles.itemRight}>
        <ThemedText style={[styles.itemAmount, { color }]}>{formatWon(t.amount)}원</ThemedText>
        <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.itemName}>
          {balance ?? name}
        </ThemedText>
      </View>
    </Pressable>
  );
}

/** 본문 좌우 여백 */
const SIDE = 17;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  // + 버튼(56, 바닥에서 16 위)에 마지막 줄이 안 가릴 만큼만 더 스크롤된다: 흰 10 + 회색 66.
  // 목록이 짧으면 남는 화면을 회색으로 채운다
  endFill: {
    flexGrow: 1,
    minHeight: 66,
    marginTop: 10,
  },
  badge: {
    position: 'absolute',
    top: 1,
    right: -2,
    minWidth: 15,
    height: 15,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: 700,
  },
  // 아래 굵은 회색 띠로 월·요약과 내역을 나눈다
  top: {
    paddingBottom: 10,
    borderBottomWidth: 10,
  },
  // 월 이동과 요약을 담은 흰 덩어리
  topCard: {},
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 8,
  },
  // 탭 제목 (설정 탭 "설정" 과 같은 크기)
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
  // 보기·필터·알림 세 버튼은 같은 34 상자 (필터 버튼과 같은 크기)
  calIcon: {
    width: 18.5,
    height: 15.5,
    borderWidth: 1.6,
    borderRadius: 2,
  },
  calIconBar: {
    height: 1.45,
    marginTop: 3.5,
  },
  viewButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 34,
    height: 34,
  },
  monthIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
    marginRight: -6,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SIDE,
    gap: 14,
    paddingTop: 7,
    paddingBottom: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SIDE,
    paddingTop: 6,
    marginBottom: 6,
  },
  summaryBox: {
    flex: 1,
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
  },
  filterNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
    paddingTop: 10,
  },
  filterNoteText: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  summaryLabel: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  summaryValue: {
    fontSize: 14.5,
    lineHeight: 20.5,
    fontVariant: ['tabular-nums'],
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
  band: {
    height: 10,
    marginTop: 6,
  },
  sticky: {},
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SIDE,
    paddingTop: 12,
    paddingBottom: 3,
  },
  // 오른쪽 끝에서 1 만큼 안쪽으로
  pendingNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SIDE,
    paddingTop: 4,
    paddingBottom: 8,
  },
  pendingNoteText: {
    fontSize: 12,
    lineHeight: 17,
  },
  pendingButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 34,
    height: 34,
  },
  sectionTitle: {
    fontSize: 15.5,
    lineHeight: 22,
    fontWeight: 600,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SIDE,
    paddingTop: 18,
    paddingBottom: 11,
  },
  dayTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  dayBand: {
    // 설정 화면 묶음 사이 띠와 같은 두께
    height: 10,
    marginTop: 10,
  },
  dayTotal: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: SIDE - RowInset,
    paddingVertical: 13,
    // 내용이 없어 한 줄뿐인 내역도 두 줄짜리와 높이가 같게
    minHeight: 64,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    fontSize: 14.5,
    lineHeight: 20.5,
    fontWeight: 500,
  },
  itemMemo: {
    fontSize: 12.5,
    fontWeight: 400,
  },
  secondLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  shrink: {
    flexShrink: 1,
  },
  itemName: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  // 오른쪽: 금액 아래 쓴 사람 이름. 왼쪽 두 줄과 높이를 맞춘다
  itemRight: {
    alignItems: 'flex-end',
    gap: 4,
    maxWidth: '45%',
  },
  itemAmount: {
    fontSize: 14.5,
    lineHeight: 19.5,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.five,
  },
  error: {
    textAlign: 'center',
    color: '#D93025',
  },
});
