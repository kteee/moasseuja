import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Chip, ChipRow, Field } from '@/components/ui/form';
import { TextField } from '@/components/ui/text-field';
import {
  type AssetGroup,
  useAssetGroups,
  useDeleteAssetGroup,
  useReorderAssetGroups,
  useSaveAssetGroup,
} from '@/features/assets/api';
import { ASSET_ICON_KEYS, AssetIcon } from '@/features/assets/asset-icon';
import { GroupTitle, MenuRow, SIDE, SubScreen } from '@/features/settings/menu-parts';
import { useTheme } from '@/hooks/use-theme';

const MAX_NAME = 20;

/** 설정 > 자산 종류: 예금·적금·카드·대출 같은 종류를 추가·이름 바꾸기·삭제한다. */
export function AssetGroupScreen({
  householdId,
  onClose,
}: {
  householdId: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  const groups = useAssetGroups(householdId);
  /** 'new' 면 새 종류, 아니면 고치는 종류 */
  const [editing, setEditing] = useState<AssetGroup | 'new' | null>(null);
  /** 순서 편집 중이면 줄마다 ▲▼ 가 나오고, 줄을 눌러도 시트가 안 뜬다 */
  const [ordering, setOrdering] = useState(false);
  const reorder = useReorderAssetGroups(householdId);

  const list = groups.data ?? [];
  const assets = list.filter((g) => !g.debt);
  const debts = list.filter((g) => g.debt);
  const nextOrder = list.reduce((m, g) => Math.max(m, g.sort_order), 0) + 1;

  /** 같은 묶음(자산 / 부채) 안에서 한 칸 옮긴다. 전체 순서는 자산 묶음 → 부채 묶음. */
  function move(section: AssetGroup[], index: number, by: -1 | 1) {
    const to = index + by;
    if (to < 0 || to >= section.length) return;
    const next = [...section];
    [next[index], next[to]] = [next[to], next[index]];
    const ordered = section === assets ? [...next, ...debts] : [...assets, ...next];
    reorder.mutate(ordered.map((g) => g.id));
  }

  const rows = (section: AssetGroup[]) =>
    section.map((g, i) => (
      <MenuRow
        key={g.id}
        left={<AssetIcon icon={g.icon} size={36} />}
        title={g.name}
        onPress={ordering ? undefined : () => setEditing(g)}
        right={
          ordering ? (
            <View style={styles.arrows}>
              {([-1, 1] as const).map((by) => {
                const off = by === -1 ? i === 0 : i === section.length - 1;
                return (
                  <Pressable
                    key={by}
                    accessibilityRole="button"
                    accessibilityLabel={`${g.name} ${by === -1 ? '위로' : '아래로'}`}
                    disabled={off}
                    hitSlop={4}
                    onPress={() => move(section, i, by)}
                    style={styles.arrowButton}>
                    <SymbolView
                      name={
                        by === -1
                          ? {
                              ios: 'chevron.up',
                              android: 'keyboard_arrow_up',
                              web: 'keyboard_arrow_up',
                            }
                          : {
                              ios: 'chevron.down',
                              android: 'keyboard_arrow_down',
                              web: 'keyboard_arrow_down',
                            }
                      }
                      size={24}
                      tintColor={off ? theme.backgroundSelected : theme.textSoft}
                    />
                  </Pressable>
                );
              })}
            </View>
          ) : undefined
        }
      />
    ));

  return (
    <SubScreen
      title="자산 그룹"
      onClose={onClose}
      right={
        <View style={styles.headerRight}>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOrdering(!ordering)}>
            <ThemedText
              style={[styles.orderText, { color: ordering ? theme.primary : theme.textSoft }]}>
              {ordering ? '완료' : '순서 편집'}
            </ThemedText>
          </Pressable>
          {!ordering && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="그룹 추가"
              hitSlop={10}
              onPress={() => setEditing('new')}>
              <SymbolView
                name={{ ios: 'plus', android: 'add', web: 'add' }}
                size={26}
                tintColor={theme.text}
              />
            </Pressable>
          )}
        </View>
      }>
      <GroupTitle title="자산" first />
      {rows(assets)}

      <GroupTitle title="부채" />
      {rows(debts)}

      {reorder.error && (
        <ThemedText style={[styles.note, { color: theme.expense }]}>
          {reorder.error.message}
        </ThemedText>
      )}
      {groups.error && (
        <ThemedText style={[styles.note, { color: theme.expense }]}>
          {groups.error.message}
        </ThemedText>
      )}

      {editing !== null && (
        <GroupSheet
          householdId={householdId}
          editing={editing === 'new' ? null : editing}
          nextOrder={nextOrder}
          onClose={() => setEditing(null)}
        />
      )}
    </SubScreen>
  );
}

/** 종류 하나를 넣거나 고치는 시트: 이름, 자산/부채, 아이콘 */
function GroupSheet({
  householdId,
  editing,
  nextOrder,
  onClose,
}: {
  householdId: string;
  editing: AssetGroup | null;
  nextOrder: number;
  onClose: () => void;
}) {
  const theme = useTheme();
  const save = useSaveAssetGroup(householdId);
  const remove = useDeleteAssetGroup(householdId);
  const [name, setName] = useState(editing?.name ?? '');
  const [debt, setDebt] = useState(editing?.debt ?? false);
  const [icon, setIcon] = useState(editing?.icon ?? 'other');

  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;

  return (
    <BottomSheet title={editing ? '자산 그룹 수정' : '자산 그룹 추가'} onClose={onClose}>
      {(close) => (
        <View style={styles.sheet}>
          <Field label="구분">
            <ChipRow>
              <Chip label="자산" selected={!debt} onPress={() => setDebt(false)} />
              <Chip label="부채" selected={debt} onPress={() => setDebt(true)} />
            </ChipRow>
          </Field>

          <Field label="이름">
            <TextField
              value={name}
              onChangeText={setName}
              placeholder="예: 비상금"
              maxLength={MAX_NAME}
              editable={!busy}
            />
          </Field>

          <Field label="아이콘">
            <View style={styles.icons}>
              {ASSET_ICON_KEYS.map((key) => {
                const on = key === icon;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setIcon(key)}
                    style={[styles.iconCell, { borderColor: on ? theme.primary : 'transparent' }]}>
                    <AssetIcon icon={key} size={38} />
                  </Pressable>
                );
              })}
            </View>
          </Field>

          {error && (
            <ThemedText style={[styles.error, { color: theme.expense }]}>
              {error.message}
            </ThemedText>
          )}

          <Button
            label={save.isPending ? '저장 중…' : '저장'}
            disabled={busy || name.trim().length === 0}
            onPress={() =>
              save.mutate({ id: editing?.id, name, debt, icon, nextOrder }, { onSuccess: close })
            }
          />
          {editing && (
            <Button
              label="삭제"
              variant="secondary"
              disabled={busy}
              onPress={() =>
                Alert.alert(`'${editing.name}' 그룹을 삭제할까요?`, '삭제하면 되돌릴 수 없어요.', [
                  { text: '취소', style: 'cancel' },
                  {
                    text: '삭제',
                    style: 'destructive',
                    onPress: () => remove.mutate(editing.id, { onSuccess: close }),
                  },
                ])
              }
            />
          )}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  orderText: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: 600,
  },
  arrows: {
    flexDirection: 'row',
    gap: 2,
  },
  arrowButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 36,
  },
  note: {
    paddingHorizontal: SIDE,
    paddingTop: 16,
    fontSize: 13,
    lineHeight: 19,
  },
  sheet: {
    gap: 16,
  },
  icons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  iconCell: {
    padding: 3,
    borderWidth: 2,
    borderRadius: 24,
  },
  error: {
    textAlign: 'center',
  },
});
