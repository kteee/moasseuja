import { SymbolView } from 'expo-symbols';
import { Fragment, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { RowInset, RowRadius } from '@/constants/theme';
import { ThemedText } from '@/components/themed-text';
import { Fab } from '@/components/ui/fab';
import { type Asset, useAssetGroups, useAssets, useNetWorthHistory } from '@/features/assets/api';
import { AssetIcon } from '@/features/assets/asset-icon';
import { AssetDetail } from '@/features/assets/asset-detail';
import { AssetForm } from '@/features/assets/asset-form';
import { AssetGroupScreen } from '@/features/assets/asset-group-manager';
import { NetWorthTrend, signed, toTrendRows } from '@/features/assets/net-worth-trend';
import { type Household, memberName, useMembers } from '@/features/household/api';
import { HouseholdPicker } from '@/features/household/household-picker';
import { useTheme } from '@/hooks/use-theme';
import { formatWon } from '@/lib/format';

/** 월별 추이 화면에서 보여줄 달 수 */
const TREND_MONTHS = 12;

/** 자산 탭: 가계부 탭과 같은 짜임. 제목 줄 → 요약 네모 셋 → 회색 띠 → 종류별 목록 → 월별 추이. */
export function AssetBoard({
  household,
  households,
  userId,
}: {
  household: Household;
  households: Household[];
  userId: string;
}) {
  const theme = useTheme();
  const assets = useAssets(household.id);
  const groups = useAssetGroups(household.id);
  const history = useNetWorthHistory(household.id, TREND_MONTHS);
  const members = useMembers(household.id);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [picking, setPicking] = useState(false);
  const [showTrend, setShowTrend] = useState(false);
  const [managingGroups, setManagingGroups] = useState(false);
  /** 상세 화면을 연 자산 id (금액이 바뀌어도 최신 값을 보이게 id 로 들고 있는다) */
  const [viewingId, setViewingId] = useState<string | null>(null);

  const list = assets.data ?? [];
  // 지운 자산이면 undefined 가 되어 상세 화면이 저절로 닫힌다
  const viewing = viewingId ? list.find((a) => a.id === viewingId) : undefined;
  const viewingGroup = groups.data?.find((g) => g.id === viewing?.group_id);
  const totalAssets = list.filter((a) => !a.debt).reduce((s, a) => s + a.amount, 0);
  const totalDebts = list.filter((a) => a.debt).reduce((s, a) => s + a.amount, 0);
  const netWorth = totalAssets - totalDebts;

  const trend = toTrendRows(history.data ?? []);
  const lastMonth = trend[1];
  const change = lastMonth?.known ? netWorth - (lastMonth.assets - lastMonth.debts) : null;

  const error = assets.error ?? groups.error ?? history.error;

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 위쪽: 제목 줄과 요약. 아래는 굵은 회색 띠 */}
        <View style={[styles.top, { borderColor: theme.backgroundElement }]}>
          <View style={styles.titleRow}>
            <ThemedText style={styles.pageTitle}>자산</ThemedText>
            {/* 누르면 가계부를 바꾸는 시트가 올라온다 (가계부 탭과 같은 것) */}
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

          {/* 가계부의 월 줄 자리: 왼쪽 지난달과의 차이(글자), 오른쪽 월별 추이·그룹 관리 버튼 */}
          <View style={styles.trendRow}>
            {/* "전월 대비" 는 회색, 금액만 색 (늘면 파랑, 줄면 빨강) */}
            {change !== null && (
              <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.change}>
                {change === 0 ? (
                  '전월 대비 변동 없음'
                ) : (
                  <>
                    전월 대비{'  '}
                    <ThemedText
                      style={[
                        styles.changeAmount,
                        { color: change > 0 ? theme.income : theme.expense },
                      ]}>
                      {/* 부호 대신 화살표: 늘면 ▲ 파랑, 줄면 ▼ 빨강 */}
                      <ThemedText
                        style={[
                          styles.changeArrow,
                          { color: change > 0 ? theme.income : theme.expense },
                        ]}>
                        {change > 0 ? '▲' : '▼'}
                      </ThemedText>{' '}
                      {formatWon(Math.abs(change))}원
                    </ThemedText>
                  </>
                )}
              </ThemedText>
            )}
            <View style={styles.flex} />
            <View style={styles.rowButtons}>
              <Pressable
                accessibilityRole="button"
                hitSlop={4}
                style={({ pressed }) => [
                  styles.groupsButton,
                  { backgroundColor: pressed ? theme.backgroundElement : theme.backgroundSubtle },
                ]}
                onPress={() => setShowTrend(true)}>
                <ThemedText themeColor="textSecondary" style={styles.groupsButtonText}>
                  월별 추이
                </ThemedText>
                <SymbolView
                  name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                  size={15}
                  tintColor={theme.textSecondary}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="자산 그룹 관리"
                hitSlop={4}
                style={({ pressed }) => [
                  styles.groupsButton,
                  { backgroundColor: pressed ? theme.backgroundElement : theme.backgroundSubtle },
                ]}
                onPress={() => setManagingGroups(true)}>
                <ThemedText themeColor="textSecondary" style={styles.groupsButtonText}>
                  자산 그룹
                </ThemedText>
                <SymbolView
                  name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                  size={15}
                  tintColor={theme.textSecondary}
                />
              </Pressable>
            </View>
          </View>

          {/* 요약: 연회색 네모 세 개 (자산 | 부채 | 합계) */}
          <View style={styles.summaryRow}>
            {[
              { label: '자산', value: `${signed(totalAssets)}원`, color: theme.income },
              { label: '부채', value: `${signed(totalDebts)}원`, color: theme.expense },
              { label: '합계', value: `${signed(netWorth)}원`, color: theme.text },
            ].map((box) => (
              <View
                key={box.label}
                style={[styles.summaryBox, { backgroundColor: theme.backgroundSubtle }]}>
                <ThemedText themeColor="textSecondary" style={styles.summaryLabel}>
                  {box.label}
                </ThemedText>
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
        </View>

        {/* 종류별 묶음: 가계부의 날짜 줄처럼 종류 이름과 소계, 그 아래 자산 줄 */}
        {[
          ...(groups.data ?? []).filter((g) => !g.debt),
          ...(groups.data ?? []).filter((g) => g.debt),
        ].map((g, gi, all) => {
          const items = list.filter((a) => a.group_id === g.id);
          // 앞에 자산이 들어 있는 종류가 있으면 그 사이를 회색 띠로 나눈다
          const first = !all.slice(0, gi).some((x) => list.some((a) => a.group_id === x.id));
          if (items.length === 0) return null;
          const subtotal = items.reduce((s, a) => s + a.amount, 0);
          const debt = g.debt;
          const label = g.name;
          return (
            <Fragment key={g.id}>
              {!first && (
                <View style={[styles.groupBand, { backgroundColor: theme.backgroundElement }]} />
              )}
              <View style={styles.groupHeader}>
                {/* 그룹 이름 */}
                <View style={styles.groupName}>
                  <ThemedText themeColor="textSecondary" style={styles.groupTitle}>
                    {label}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.groupBadge,
                    { backgroundColor: debt ? theme.expenseSoft : theme.incomeSoft },
                  ]}>
                  <ThemedText
                    style={[styles.groupTotal, { color: debt ? theme.expense : theme.income }]}>
                    {signed(subtotal)}원
                  </ThemedText>
                </View>
              </View>
              {items.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => setViewingId(a.id)}
                  style={({ pressed }) => [
                    styles.item,
                    pressed && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <AssetIcon icon={g.icon} />
                  <View style={styles.itemText}>
                    {/* 이름 옆에 메모를 작은 회색으로 */}
                    <ThemedText numberOfLines={1} style={styles.itemTitle}>
                      {a.name}
                      {a.memo && (
                        <ThemedText themeColor="textSecondary" style={styles.itemMemo}>
                          {'  '}
                          {a.memo}
                        </ThemedText>
                      )}
                    </ThemedText>
                    <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.itemSub}>
                      {a.owner_id ? memberName(members.data, a.owner_id) : '공동'}
                    </ThemedText>
                  </View>
                  <ThemedText style={styles.itemAmount}>{signed(a.amount)}원</ThemedText>
                </Pressable>
              ))}
            </Fragment>
          );
        })}

        {list.length === 0 && (
          <ThemedText themeColor="textSecondary" style={styles.empty}>
            {assets.isPending ? '불러오는 중…' : '아직 적어둔 자산이 없어요'}
          </ThemedText>
        )}

        {error && <ThemedText style={styles.error}>{error.message}</ThemedText>}

        {/* 목록 끝: 흰 여백 대신 회색으로 화면 끝까지 채운다 */}
        <View style={[styles.endFill, { backgroundColor: theme.backgroundElement }]} />
      </ScrollView>

      {showTrend && (
        <NetWorthTrend householdId={household.id} onClose={() => setShowTrend(false)} />
      )}

      <Modal
        visible={managingGroups}
        animationType="slide"
        onRequestClose={() => setManagingGroups(false)}>
        <AssetGroupScreen householdId={household.id} onClose={() => setManagingGroups(false)} />
      </Modal>

      {/* 자산 상세: 그 자산 내역. 수정은 상세 화면 오른쪽 위 "수정" 으로 */}
      <Modal
        visible={viewing !== undefined}
        animationType="slide"
        onRequestClose={() => setViewingId(null)}>
        {viewing && (
          <AssetDetail
            asset={viewing}
            groupIcon={viewingGroup?.icon ?? 'other'}
            groupName={viewingGroup?.name ?? ''}
            householdId={household.id}
            userId={userId}
            assetName={(id) => list.find((x) => x.id === id)?.name ?? null}
            onClose={() => setViewingId(null)}
            onEdit={() => setEditing(viewing)}
          />
        )}
      </Modal>

      <HouseholdPicker
        visible={picking}
        userId={userId}
        current={household}
        households={households}
        onClose={() => setPicking(false)}
      />

      <Fab label="자산 추가" onPress={() => setAdding(true)} />

      <AssetForm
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

/** 가계부 화면과 같은 좌우 여백 */
const SIDE = 17;

// 크기·여백은 가계부 탭(ledger.tsx)과 맞춘다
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
  top: {
    paddingBottom: 10,
    borderBottomWidth: 10,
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
  summaryLabel: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  summaryValue: {
    fontSize: 15,
    lineHeight: 21,
    fontVariant: ['tabular-nums'],
  },
  // 가계부 월 줄(위 7 + 버튼 34 + 아래 10)과 같은 높이라 요약 네모가 같은 자리에 온다
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SIDE,
    paddingTop: 7,
    paddingBottom: 10,
    // 버튼(30)이 가계부 아이콘 버튼(34)보다 낮아서 줄 높이를 맞춘다
    minHeight: 51,
  },
  groupsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    height: 30,
    paddingLeft: 11,
    paddingRight: 6,
    borderRadius: 8,
  },
  groupsButtonText: {
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  change: {
    fontSize: 13,
    lineHeight: 19,
    flexShrink: 1,
  },
  changeArrow: {
    fontSize: 11,
    lineHeight: 20,
  },
  changeAmount: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: 400,
    fontVariant: ['tabular-nums'],
  },
  rowButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  groupBand: {
    // 설정·가계부와 같은 두께
    height: 10,
    marginTop: 10,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SIDE,
    paddingTop: 18,
    paddingBottom: 8,
  },
  groupName: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  groupTitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  groupBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  groupTotal: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingLeft: SIDE - RowInset,
    paddingRight: SIDE - RowInset,
    paddingVertical: 9,
    minHeight: 64,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: 500,
  },
  itemMemo: {
    fontSize: 12.5,
    fontWeight: 400,
  },
  itemSub: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  itemAmount: {
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    textAlign: 'center',
    fontSize: 14,
    paddingTop: 40,
  },
  error: {
    textAlign: 'center',
    color: '#D93025',
    paddingTop: 12,
  },
});
