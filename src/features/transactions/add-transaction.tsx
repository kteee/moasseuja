import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import {
  type Transaction,
  type TxKind,
  useAddTransaction,
  useCategories,
  useDeleteTransaction,
  useUpdateTransaction,
} from '@/features/transactions/api';
import { type Asset, type AssetGroup, useAssetGroups, useAssets } from '@/features/assets/api';
import { CategoryIcon } from '@/features/transactions/category-icon';
import { useTheme } from '@/hooks/use-theme';
import {
  formatDayLabel,
  formatTimeLabel,
  formatWon,
  parseDateString,
  toDateString,
  toTimeString,
} from '@/lib/format';

type Props = {
  visible: boolean;
  householdId: string;
  userId: string;
  /** 넘기면 그 내역을 고치는 양식이 되고, 없으면 새 내역을 넣는 양식이 된다 */
  editing?: Transaction | null;
  onClose: () => void;
};

/** 내역을 새로 넣거나 고치는 양식. */
export function AddTransaction({ visible, householdId, userId, editing = null, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {/* 열 때마다 처음 상태로 시작하도록 안쪽을 따로 둔다 */}
      {visible && (
        <Form householdId={householdId} userId={userId} editing={editing} onClose={onClose} />
      )}
    </Modal>
  );
}

function Form({
  householdId,
  userId,
  editing,
  onClose,
}: Omit<Props, 'visible' | 'editing'> & { editing: Transaction | null }) {
  const theme = useTheme();
  const categories = useCategories(householdId);
  const add = useAddTransaction(householdId, userId);
  const update = useUpdateTransaction(householdId);
  const remove = useDeleteTransaction(householdId);

  const [kind, setKind] = useState<TxKind>(editing?.kind ?? 'expense');
  const [digits, setDigits] = useState(editing ? String(editing.amount) : '');
  const [categoryId, setCategoryId] = useState<string | null>(editing?.category_id ?? null);
  // 자산: 지출·수입은 assetId 하나, 이체는 assetId(보내는 쪽) → toAssetId(받는 쪽). 이체는 내 자산끼리만
  const assets = useAssets(householdId);
  const [assetId, setAssetId] = useState<string | null>(editing?.asset_id ?? null);
  const [toAssetId, setToAssetId] = useState<string | null>(
    editing?.kind === 'transfer' ? editing.to_asset_id : null,
  );
  const assetGroups = useAssetGroups(householdId).data ?? [];
  const sortedAssets = sortAssets(assets.data ?? [], assetGroups);
  // 자산은 꼭 골라야 저장된다. 이체는 받는 쪽도 골라야 하고, 같은 자산끼리는 안 된다.
  const assetReady =
    assetId !== null && (kind !== 'transfer' || (toAssetId !== null && toAssetId !== assetId));
  // 날짜와 시각을 Date 하나에 담는다. 시간이 없던 예전 내역을 고칠 때는 hasTime 이 false 다.
  const [when, setWhen] = useState(() => {
    if (!editing) return new Date();
    const d = parseDateString(editing.occurred_on);
    if (editing.occurred_time) {
      const [h, m] = editing.occurred_time.split(':').map(Number);
      d.setHours(h, m);
    }
    return d;
  });
  const [hasTime, setHasTime] = useState(!editing || editing.occurred_time !== null);
  const [merchant, setMerchant] = useState(editing?.merchant ?? '');
  const [memo, setMemo] = useState(editing?.memo ?? '');

  const busy = add.isPending || update.isPending || remove.isPending;
  const error = add.error ?? update.error ?? remove.error;

  const amount = digits === '' ? 0 : Number(digits);
  const options = (categories.data ?? []).filter((c) => c.kind === kind);
  // 대분류 칩을 먼저 보이고, 대분류를 고르면 그 아래 소분류 칩이 나온다.
  // categoryId 는 소분류를 골랐으면 소분류, 아니면 대분류를 가리킨다.
  const mains = options.filter((c) => !c.parent_id);
  const picked = options.find((c) => c.id === categoryId);
  // 필수: 자산·분류·금액. 이체는 분류가 없다.
  const ready = amount > 0 && assetReady && (kind === 'transfer' || picked !== undefined);
  const mainId = picked ? (picked.parent_id ?? picked.id) : null;
  const subs = options.filter((c) => mainId !== null && c.parent_id === mainId);
  const mainName = mains.find((m) => m.id === mainId)?.name ?? null;
  /** 칸에 보이는 글: "식비" 또는 "식비 > 외식" */
  const categoryLabel = picked
    ? picked.parent_id
      ? `${mainName ?? ''} > ${picked.name}`
      : picked.name
    : null;
  const [pickingCategory, setPickingCategory] = useState(false);
  /** 폰 기본 달력/시계 창을 띄워 날짜나 시각만 바꾼다 */
  function pick(mode: 'date' | 'time') {
    DateTimePickerAndroid.open({
      value: when,
      mode,
      is24Hour: false,
      onChange: (event, picked) => {
        if (event.type !== 'set' || !picked) return;
        const next = new Date(when);
        if (mode === 'date')
          next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
        else {
          next.setHours(picked.getHours(), picked.getMinutes());
          setHasTime(true);
        }
        setWhen(next);
      },
    });
  }

  function save() {
    const input = {
      kind,
      amount,
      occurred_on: toDateString(when),
      occurred_time: hasTime ? toTimeString(when) : null,
      asset_id: assetId,
      to_asset_id: kind === 'transfer' ? toAssetId : null,
      category_id: kind === 'transfer' ? null : categoryId,
      merchant,
      memo,
    };
    if (editing) update.mutate({ id: editing.id, ...input }, { onSuccess: onClose });
    else add.mutate(input, { onSuccess: onClose });
  }

  function confirmDelete() {
    if (!editing) return;
    Alert.alert('이 내역을 삭제할까요?', '삭제하면 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => remove.mutate(editing.id, { onSuccess: onClose }),
      },
    ]);
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        {/* 키보드가 올라오면 그만큼 화면과 아래 저장 버튼도 같이 올라온다 */}
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          {/* 맨 위: 제목과 닫기(X) */}
          <View style={styles.header}>
            <ThemedText style={styles.title}>{editing ? '내역 수정' : '내역 추가'}</ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              hitSlop={12}
              onPress={onClose}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                size={24}
                tintColor={theme.textSoft}
              />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* 구분: 가계부 화면의 목록·달력 버튼과 같은 모양의 세 칸 */}
            <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
              {(['expense', 'income', 'transfer'] as const).map((k) => {
                const on = kind === k;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setKind(k);
                      setCategoryId(null);
                    }}
                    style={[
                      styles.segmentItem,
                      on && [styles.segmentOn, { backgroundColor: theme.surface }],
                    ]}>
                    <ThemedText
                      themeColor={on ? 'text' : 'textSecondary'}
                      style={[styles.segmentText, on && styles.bold]}>
                      {k === 'expense' ? '지출' : k === 'income' ? '수입' : '이체'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            <Field label="날짜">
              {/* 입력칸 모양 상자 안에 "날짜 시각" 을 나란히. 시각 글자를 누르면 시계, 나머지 어디를 눌러도 달력이 뜬다 */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`날짜 ${formatDayLabel(when)}`}
                onPress={() => pick('date')}
                style={[
                  styles.dateBox,
                  { backgroundColor: theme.surface, borderColor: theme.backgroundSelected },
                ]}>
                <SymbolView
                  name={{ ios: 'calendar', android: 'calendar_today', web: 'calendar_today' }}
                  size={18}
                  tintColor={theme.textSecondary}
                />
                <ThemedText style={styles.dateText}>{formatDayLabel(when)}</ThemedText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={hasTime ? `시각 ${formatTimeLabel(when)}` : '시각 고르기'}
                  hitSlop={{ top: 12, bottom: 12 }}
                  onPress={() => pick('time')}>
                  <ThemedText
                    themeColor={hasTime ? 'text' : 'textSecondary'}
                    style={styles.dateText}>
                    {hasTime ? formatTimeLabel(when) : '시간 선택'}
                  </ThemedText>
                </Pressable>
              </Pressable>
            </Field>

            {kind === 'transfer' ? (
              // 이체: [보내는 자산] → [받는 자산] 한 줄
              <Field label="자산">
                <View style={styles.transferRow}>
                  <View style={styles.flex}>
                    <AssetSelect
                      title="보내는 자산"
                      placeholder="보내는 곳"
                      groups={assetGroups}
                      assets={sortedAssets}
                      value={assetId}
                      onChange={setAssetId}
                    />
                  </View>
                  <SymbolView
                    name={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }}
                    size={18}
                    tintColor={theme.textSecondary}
                  />
                  <View style={styles.flex}>
                    <AssetSelect
                      title="받는 자산"
                      placeholder="받는 곳"
                      groups={assetGroups}
                      assets={sortedAssets.filter((a) => a.id !== assetId)}
                      value={toAssetId}
                      onChange={setToAssetId}
                    />
                  </View>
                </View>
              </Field>
            ) : (
              <Field label="자산">
                <AssetSelect
                  title="자산"
                  placeholder="자산 선택"
                  groups={assetGroups}
                  assets={sortedAssets}
                  value={assetId}
                  onChange={setAssetId}
                />
              </Field>
            )}

            {kind === 'transfer' ? (
              <ThemedText themeColor="textSecondary" style={styles.note}>
                이체는 내역에 남지만 수입·지출 합계에는 들어가지 않아요.
              </ThemedText>
            ) : (
              <Field label="분류">
                {/* 고른 분류를 보여주는 칸. 누르면 아래에서 두 칸 고르기 시트가 올라온다 */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`분류: ${categoryLabel ?? '고르지 않음'}`}
                  onPress={() => setPickingCategory(true)}
                  style={[
                    styles.selectBox,
                    { backgroundColor: theme.surface, borderColor: theme.backgroundSelected },
                  ]}>
                  <ThemedText
                    numberOfLines={1}
                    themeColor={categoryLabel ? 'text' : 'textSecondary'}
                    style={[styles.selectText, styles.flex]}>
                    {categoryLabel ?? '분류 선택'}
                  </ThemedText>
                </Pressable>
                {pickingCategory && (
                  <BottomSheet title="분류" onClose={() => setPickingCategory(false)}>
                    {/* 두 칸 고르기: 왼쪽 대분류, 오른쪽 고른 대분류의 소분류. 칸마다 따로 스크롤된다 */}
                    {(close) => (
                      <View style={[styles.picker, { borderColor: theme.backgroundSelected }]}>
                        <ScrollView
                          nestedScrollEnabled
                          showsVerticalScrollIndicator={false}
                          style={[styles.pickerLeft, { borderColor: theme.backgroundSelected }]}>
                          {mains.map((c) => {
                            const on = mainId === c.id;
                            return (
                              <Pressable
                                key={c.id}
                                accessibilityRole="button"
                                accessibilityState={{ selected: on }}
                                // 소분류가 없는 대분류는 고르자마자 닫는다
                                onPress={() => {
                                  setCategoryId(c.id);
                                  if (!options.some((o) => o.parent_id === c.id)) close();
                                }}
                                style={styles.mainItem}>
                                <CategoryIcon name={c.name} size={22} />
                                <ThemedText
                                  numberOfLines={1}
                                  style={[
                                    styles.pickerText,
                                    on && styles.bold,
                                    on && { color: theme.primary },
                                  ]}>
                                  {c.name}
                                </ThemedText>
                              </Pressable>
                            );
                          })}
                          {categories.isPending && (
                            <ThemedText themeColor="textSecondary" style={styles.pickerHint}>
                              불러오는 중…
                            </ThemedText>
                          )}
                        </ScrollView>

                        <ScrollView
                          nestedScrollEnabled
                          showsVerticalScrollIndicator={false}
                          style={styles.flex}>
                          {picked && mainId ? (
                            // 맨 위 "OO 전체" 는 소분류 없이 대분류만 고르는 것
                            [
                              {
                                id: mainId,
                                name: `${mains.find((m) => m.id === mainId)?.name ?? ''} 전체`,
                              },
                              ...subs,
                            ].map((c) => {
                              const on = categoryId === c.id;
                              return (
                                <Pressable
                                  key={c.id}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: on }}
                                  onPress={() => {
                                    setCategoryId(c.id);
                                    close();
                                  }}
                                  style={styles.subItem}>
                                  <ThemedText
                                    numberOfLines={1}
                                    themeColor={on ? 'text' : 'textSecondary'}
                                    style={[
                                      styles.pickerText,
                                      on && styles.bold,
                                      on && { color: theme.primary },
                                    ]}>
                                    {c.name}
                                  </ThemedText>
                                  {on && (
                                    <SymbolView
                                      name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                                      size={18}
                                      tintColor={theme.primary}
                                    />
                                  )}
                                </Pressable>
                              );
                            })
                          ) : (
                            <ThemedText themeColor="textSecondary" style={styles.pickerHint}>
                              왼쪽에서 분류 선택
                            </ThemedText>
                          )}
                        </ScrollView>
                      </View>
                    )}
                  </BottomSheet>
                )}
              </Field>
            )}

            <Field label="금액">
              <TextField
                value={digits === '' ? '' : formatWon(amount)}
                onChangeText={(text) =>
                  setDigits(text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12))
                }
                placeholder="0"
                keyboardType="number-pad"
                autoFocus={!editing}
                suffix="원"
              />
            </Field>

            <Field label="내용">
              <TextField
                value={merchant}
                onChangeText={setMerchant}
                placeholder="내용 입력"
                maxLength={40}
              />
            </Field>

            <Field label="메모">
              <TextField value={memo} onChangeText={setMemo} placeholder="선택" maxLength={100} />
            </Field>

            {error && (
              <ThemedText style={[styles.note, { color: theme.expense }]}>
                {error.message}
              </ThemedText>
            )}
          </ScrollView>

          {/* 맨 아래 고정 버튼: 고칠 때는 삭제 | 저장 */}
          <View style={styles.footer}>
            {editing && (
              <View style={styles.footerSide}>
                <Button label="삭제" variant="danger" disabled={busy} onPress={confirmDelete} />
              </View>
            )}
            <View style={styles.footerMain}>
              <Button
                label={add.isPending || update.isPending ? '저장 중…' : '저장'}
                disabled={!ready || busy}
                onPress={save}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** 입력칸 위 작은 회색 이름 */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      {children}
    </View>
  );
}

/** 자산 고르기 순서: 자주 쓰는 카드·통장·현금 종류가 앞에, 나머지는 종류 순서대로 */
const ASSET_ORDER = ['card', 'deposit', 'cash', 'savings', 'other', 'stock', 'real_estate', 'loan'];

function sortAssets(assets: Asset[], groups: AssetGroup[]) {
  const rank = (a: Asset) => {
    const g = groups.find((x) => x.id === a.group_id);
    const i = g ? ASSET_ORDER.indexOf(g.icon) : -1;
    return (i < 0 ? ASSET_ORDER.length : i) * 1000 + (g?.sort_order ?? 999);
  };
  return [...assets].sort((a, b) => rank(a) - rank(b));
}

/** 입력칸 모양 상자. 누르면 아래에서 자산 목록이 올라오고 하나를 고른다. */
function AssetSelect({
  title,
  placeholder,
  assets,
  groups,
  value,
  onChange,
}: {
  title: string;
  placeholder: string;
  assets: Asset[];
  /** 타일 아래에 종류 이름을 적는다 */
  groups: AssetGroup[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const label = (id: string) => groups.find((g) => g.id === id)?.name ?? '';
  const items = assets.map((a) => ({ id: a.id, name: a.name, note: label(a.group_id) }));
  const current = items.find((i) => i.id === value);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${current?.name ?? '고르지 않음'}`}
        onPress={() => setOpen(true)}
        style={[
          styles.selectBox,
          { backgroundColor: theme.surface, borderColor: theme.backgroundSelected },
        ]}>
        <ThemedText
          numberOfLines={1}
          themeColor={current ? 'text' : 'textSecondary'}
          style={[styles.selectText, styles.flex]}>
          {current?.name ?? placeholder}
        </ThemedText>
      </Pressable>

      {open && (
        <BottomSheet title={title} onClose={() => setOpen(false)}>
          {(close) =>
            items.length === 0 ? (
              <ThemedText themeColor="textSecondary" style={styles.note}>
                자산 탭에서 자산을 먼저 추가해 주세요
              </ThemedText>
            ) : (
              // 한눈에 보이게 두 줄씩 타일로 깐다
              <ScrollView style={styles.tileList} contentContainerStyle={styles.tiles}>
                {items.map((i) => {
                  const on = i.id === value;
                  return (
                    <Pressable
                      key={i.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        onChange(i.id);
                        close();
                      }}
                      style={[styles.tile, { borderColor: theme.backgroundSelected }]}>
                      {/* 고른 것은 분류처럼 파란 굵은 글씨 + 체크 */}
                      <View style={styles.tileTop}>
                        <ThemedText
                          numberOfLines={1}
                          style={[
                            styles.tileName,
                            styles.flex,
                            on && styles.bold,
                            on && { color: theme.primary },
                          ]}>
                          {i.name}
                        </ThemedText>
                        {on && (
                          <SymbolView
                            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                            size={18}
                            tintColor={theme.primary}
                          />
                        )}
                      </View>
                      <ThemedText themeColor="textSecondary" style={styles.tileNote}>
                        {i.note}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )
          }
        </BottomSheet>
      )}
    </>
  );
}

/** 가계부 화면과 같은 좌우 여백 */
const SIDE = 17;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
    paddingTop: 10,
    paddingBottom: 10,
  },
  // 가계부 화면의 "2026년 12월" 과 같은 크기
  title: {
    fontSize: 18.5,
    lineHeight: 25,
    fontWeight: 600,
  },
  content: {
    paddingHorizontal: SIDE,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 14,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 500,
  },
  bold: {
    fontWeight: 600,
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
  },
  segment: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 34,
    borderRadius: 10,
  },
  segmentOn: {
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  segmentText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  // 이체: [보내는 자산] → [받는 자산]
  transferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // 자산 고르기 상자 (날짜 상자와 같은 높이)
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 46,
    paddingLeft: 14,
    paddingRight: 10,
    borderWidth: 1,
    borderRadius: 12,
  },
  selectText: {
    fontSize: 15.5,
    lineHeight: 21,
  },
  tileList: {
    maxHeight: 420,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '48.5%',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: 12,
    gap: 2,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tileName: {
    fontSize: 15.5,
    lineHeight: 21,
  },
  tileNote: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  // 분류 두 칸 상자: 칸이 넘치면 각자 스크롤
  picker: {
    flexDirection: 'row',
    height: 340,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  pickerLeft: {
    flexGrow: 0,
    width: '44%',
    // 오른쪽 소분류 칸과 얇은 회색 선으로 나눈다
    borderRightWidth: 1,
  },
  mainItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 10,
  },
  subItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 38,
    paddingHorizontal: 14,
  },
  pickerText: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  pickerHint: {
    fontSize: 13,
    lineHeight: 18,
    padding: 14,
  },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 12,
  },
  dateText: {
    fontSize: 15.5,
    lineHeight: 21,
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SIDE,
    paddingTop: 8,
    paddingBottom: 12,
  },
  footerSide: {
    flex: 1,
  },
  footerMain: {
    flex: 2.4,
  },
});
