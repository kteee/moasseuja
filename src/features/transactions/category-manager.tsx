import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Spacing, RowInset, RowRadius } from '@/constants/theme';
import {
  type Category,
  type Kind,
  useAddCategory,
  useCategories,
  useDeleteCategory,
  useRenameCategory,
} from '@/features/transactions/api';
import { CategoryIcon } from '@/features/transactions/category-icon';
import { useTheme } from '@/hooks/use-theme';

const MAX_NAME = 20;
/** 화면 좌우 여백 (가계부 화면과 같다) */
const SIDE = 17;
/** 대분류 아이콘 크기. 소분류 줄의 가지 선이 이 아이콘 가운데에서 내려온다 */
const ICON = 34;

/** 설정 탭의 "분류 관리" 메뉴 줄. 누르면 분류 관리 화면이 아래에서 올라온다. */
export function CategoryManager({ householdId }: { householdId: string }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.menu,
          { backgroundColor: theme.backgroundElement },
          pressed && styles.pressed,
        ]}>
        <View style={styles.flex}>
          <ThemedText style={styles.menuTitle}>분류 관리</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.menuSub}>
            지출·수입 분류와 소분류
          </ThemedText>
        </View>
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={22}
          tintColor={theme.textSecondary}
        />
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <CategoryScreen householdId={householdId} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** 이름 입력 창을 띄우는 이유: 대분류 추가, 소분류 추가, 이름 고치기 */
type Dialog =
  { mode: 'addMain' } | { mode: 'addSub'; parent: Category } | { mode: 'edit'; category: Category };

/** 분류 관리 화면: 지출/수입별로 대분류 아래 소분류가 가지처럼 달린 나무 모양 목록. */
export function CategoryScreen({
  householdId,
  onClose,
}: {
  householdId: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  const categories = useCategories(householdId);
  const add = useAddCategory(householdId);
  const rename = useRenameCategory(householdId);
  const remove = useDeleteCategory(householdId);

  const [kind, setKind] = useState<Kind>('expense');
  /** 펼쳐 둔 대분류들 */
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const all = (categories.data ?? []).filter((c) => c.kind === kind);
  const mains = all.filter((c) => !c.parent_id);
  const subsOf = (id: string) => all.filter((c) => c.parent_id === id);
  const busy = add.isPending || rename.isPending || remove.isPending;
  const line = theme.backgroundSelected;

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openDialog(d: Dialog) {
    add.reset();
    rename.reset();
    remove.reset();
    setDialog(d);
  }

  function save(name: string) {
    if (!dialog) return;
    const done = { onSuccess: () => setDialog(null) };
    if (dialog.mode === 'addMain') add.mutate({ kind, name }, done);
    else if (dialog.mode === 'addSub') {
      const parentId = dialog.parent.id;
      add.mutate(
        { kind, name, parentId },
        {
          onSuccess: () => {
            setDialog(null);
            // 새 소분류가 보이게 부모를 펼친다
            setExpanded((prev) => new Set(prev).add(parentId));
          },
        },
      );
    } else if (name.trim() === dialog.category.name) setDialog(null);
    else rename.mutate({ id: dialog.category.id, name }, done);
  }

  function confirmDelete(c: Category) {
    const subCount = subsOf(c.id).length;
    Alert.alert(
      `'${c.name}' 분류를 지울까요?`,
      subCount > 0
        ? `소분류 ${subCount}개도 같이 지워져요. 이 분류로 적어둔 내역은 지워지지 않고, 분류만 빈칸(-)이 돼요.`
        : '이 분류로 적어둔 내역은 지워지지 않고, 분류만 빈칸(-)이 돼요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '지우기',
          style: 'destructive',
          onPress: () => remove.mutate(c.id, { onSuccess: () => setDialog(null) }),
        },
      ],
    );
  }

  const editIcon = (
    <SymbolView
      name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
      size={18}
      tintColor={theme.textSecondary}
    />
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        {/* 머리: 뒤로 | 제목 */}
        <View style={styles.header}>
          <Pressable accessibilityLabel="뒤로" onPress={onClose} hitSlop={10}>
            <SymbolView
              name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
              size={24}
              tintColor={theme.text}
            />
          </Pressable>
          <ThemedText style={styles.title}>수입·지출 분류 관리</ThemedText>
        </View>

        {/* 지출 | 수입 */}
        <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
          {(['expense', 'income'] as const).map((k) => {
            const on = kind === k;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setKind(k)}
                style={[
                  styles.segmentItem,
                  on && [styles.segmentOn, { backgroundColor: theme.surface }],
                ]}>
                <ThemedText
                  themeColor={on ? 'text' : 'textSecondary'}
                  style={[styles.segmentText, on && styles.bold]}>
                  {k === 'expense' ? '지출' : '수입'}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {categories.isPending && (
            <ThemedText themeColor="textSecondary" style={styles.note}>
              불러오는 중…
            </ThemedText>
          )}
          {categories.error && (
            <ThemedText style={[styles.note, { color: theme.expense }]}>
              {categories.error.message}
            </ThemedText>
          )}

          {mains.map((c) => {
            const subs = subsOf(c.id);
            const open = expanded.has(c.id);
            return (
              <View key={c.id} style={[styles.group, { borderColor: line }]}>
                {/* 대분류 줄: 누르면 소분류를 펼치고 접는다 */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  onPress={() => toggle(c.id)}
                  style={({ pressed }) => [
                    styles.mainRow,
                    pressed && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <CategoryIcon name={c.name} size={ICON} />
                  <ThemedText style={styles.mainName} numberOfLines={1}>
                    {c.name}
                  </ThemedText>
                  {subs.length > 0 && (
                    <ThemedText themeColor="textSecondary" style={styles.count}>
                      {subs.length}
                    </ThemedText>
                  )}
                  <View style={styles.flex} />
                  <Pressable
                    accessibilityLabel={`${c.name} 이름 고치기`}
                    onPress={() => openDialog({ mode: 'edit', category: c })}
                    hitSlop={10}
                    style={styles.iconButton}>
                    {editIcon}
                  </Pressable>
                  <SymbolView
                    name={{
                      ios: open ? 'chevron.up' : 'chevron.down',
                      android: open ? 'keyboard_arrow_up' : 'keyboard_arrow_down',
                      web: open ? 'keyboard_arrow_up' : 'keyboard_arrow_down',
                    }}
                    size={22}
                    tintColor={theme.textSecondary}
                  />
                </Pressable>

                {/* 소분류: 대분류 아이콘 가운데에서 내려오는 가지 선에 매달린다 */}
                {open && (
                  <View style={styles.children}>
                    {subs.map((sc) => (
                      <Pressable
                        key={sc.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${sc.name} 이름 고치기`}
                        onPress={() => openDialog({ mode: 'edit', category: sc })}
                        style={({ pressed }) => [
                          styles.childRow,
                          pressed && { backgroundColor: theme.backgroundElement },
                        ]}>
                        <Branch color={line} />
                        <ThemedText style={styles.childName} numberOfLines={1}>
                          {sc.name}
                        </ThemedText>
                        {editIcon}
                      </Pressable>
                    ))}
                    {/* 마지막 가지: 소분류 추가 */}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openDialog({ mode: 'addSub', parent: c })}
                      style={({ pressed }) => [
                        styles.childRow,
                        pressed && { backgroundColor: theme.backgroundElement },
                      ]}>
                      <Branch color={line} last />
                      <ThemedText style={[styles.childName, { color: theme.primary }]}>
                        + 소분류 추가
                      </ThemedText>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}

          {!categories.isPending && (
            <Pressable
              accessibilityRole="button"
              onPress={() => openDialog({ mode: 'addMain' })}
              style={({ pressed }) => [
                styles.addMain,
                pressed && { backgroundColor: theme.backgroundElement },
              ]}>
              <View style={[styles.addCircle, { borderColor: theme.backgroundSelected }]}>
                <SymbolView
                  name={{ ios: 'plus', android: 'add', web: 'add' }}
                  size={18}
                  tintColor={theme.primary}
                />
              </View>
              <ThemedText style={[styles.mainName, { color: theme.primary }]}>
                {kind === 'expense' ? '지출' : '수입'} 분류 추가
              </ThemedText>
            </Pressable>
          )}
        </ScrollView>
      </SafeAreaView>

      {dialog && (
        <NameDialog
          title={
            dialog.mode === 'addMain'
              ? `새 ${kind === 'expense' ? '지출' : '수입'} 분류`
              : dialog.mode === 'addSub'
                ? `'${dialog.parent.name}' 아래 새 소분류`
                : dialog.category.parent_id
                  ? '소분류 이름 고치기'
                  : '분류 이름 고치기'
          }
          initial={dialog.mode === 'edit' ? dialog.category.name : ''}
          busy={busy}
          error={(add.error ?? rename.error ?? remove.error)?.message ?? null}
          onSave={save}
          onDelete={dialog.mode === 'edit' ? () => confirmDelete(dialog.category) : undefined}
          onClose={() => setDialog(null)}
        />
      )}
    </ThemedView>
  );
}

/** 소분류 줄 왼쪽의 가지 선: ├ (마지막이면 └) */
function Branch({ color, last = false }: { color: string; last?: boolean }) {
  return (
    <View style={styles.branch}>
      <View style={[styles.branchV, last && styles.branchVLast, { backgroundColor: color }]} />
      <View style={[styles.branchH, { backgroundColor: color }]} />
    </View>
  );
}

/** 이름을 넣거나 고치는 작은 창. 고칠 때는 지우기 버튼도 있다. */
function NameDialog({
  title,
  initial,
  busy,
  error,
  onSave,
  onDelete,
  onClose,
}: {
  title: string;
  initial: string;
  busy: boolean;
  error: string | null;
  onSave: (name: string) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState(initial);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.dim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
        <View style={[styles.dialog, { backgroundColor: theme.surface }]}>
          <ThemedText style={styles.dialogTitle}>{title}</ThemedText>
          <TextField
            value={name}
            onChangeText={setName}
            placeholder="이름"
            maxLength={MAX_NAME}
            autoFocus
            editable={!busy}
            onSubmitEditing={() => {
              if (name.trim()) onSave(name);
            }}
          />
          {error && (
            <ThemedText style={[styles.dialogError, { color: theme.expense }]}>{error}</ThemedText>
          )}
          <View style={styles.buttons}>
            {onDelete && (
              <View style={styles.flex}>
                <Button label="지우기" variant="danger" disabled={busy} onPress={onDelete} />
              </View>
            )}
            <View style={styles.flex}>
              <Button label="취소" variant="secondary" disabled={busy} onPress={onClose} />
            </View>
            <View style={styles.flex}>
              <Button
                label="저장"
                disabled={busy || name.trim().length === 0}
                onPress={() => onSave(name)}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  bold: {
    fontWeight: 600,
  },
  // 설정 탭의 메뉴 줄 (다른 설정 카드와 같은 둥근 회색 상자)
  menu: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: 18,
    borderRadius: Spacing.four,
  },
  menuTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: 600,
  },
  menuSub: {
    fontSize: 13,
    lineHeight: 18,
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
  segment: {
    flexDirection: 'row',
    marginHorizontal: SIDE,
    marginBottom: 8,
    padding: 3,
    borderRadius: 12,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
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
    fontSize: 14.5,
    lineHeight: 20,
  },
  list: {
    paddingBottom: 40,
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: SIDE,
    paddingVertical: 8,
  },
  // 대분류 하나와 그 소분류 묶음. 아래 얇은 선으로 다음 묶음과 나눈다
  group: {
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SIDE - RowInset,
    paddingVertical: 12,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  mainName: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: 600,
    flexShrink: 1,
  },
  count: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  iconButton: {
    padding: 4,
    marginRight: 6,
  },
  children: {
    paddingBottom: 8,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingLeft: SIDE - RowInset,
    paddingRight: SIDE + 4 - RowInset,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  childName: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
  },
  // 가지 선 자리: 대분류 아이콘 너비만큼 + 조금
  branch: {
    alignSelf: 'stretch',
    width: ICON + 14,
  },
  branchV: {
    position: 'absolute',
    left: ICON / 2 - 1,
    top: 0,
    bottom: 0,
    width: 2,
  },
  branchVLast: {
    bottom: '50%',
  },
  branchH: {
    position: 'absolute',
    left: ICON / 2 - 1,
    top: '50%',
    width: ICON / 2 + 4,
    height: 2,
  },
  addMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SIDE - RowInset,
    paddingVertical: 14,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  addCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    width: ICON,
    height: ICON,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: ICON / 2,
  },
  // 이름 창: 키보드에 가리지 않게 화면 위쪽에 띄운다
  dim: {
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: '30%',
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  dialog: {
    gap: 14,
    padding: 20,
    borderRadius: 16,
  },
  dialogTitle: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: 600,
  },
  dialogError: {
    fontSize: 13,
    lineHeight: 18,
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
  },
});
