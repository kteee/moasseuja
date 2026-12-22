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
import { Button } from '@/components/ui/button';
import { Chip, ChipRow, Field } from '@/components/ui/form';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { type Asset, useAssetGroups, useDeleteAsset, useSaveAsset } from '@/features/assets/api';
import { memberName, useMembers } from '@/features/household/api';
import { useTheme } from '@/hooks/use-theme';
import { formatWon } from '@/lib/format';

type Props = {
  visible: boolean;
  householdId: string;
  userId: string;
  /** 넘기면 그 자산을 고치는 양식이 되고, 없으면 새로 넣는 양식이 된다 */
  editing: Asset | null;
  onClose: () => void;
};

/** 자산·부채를 새로 넣거나 고치는 양식. */
export function AssetForm({ visible, householdId, userId, editing, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {/* 열 때마다 처음 상태로 시작하도록 안쪽을 따로 둔다 */}
      {visible && (
        <Form householdId={householdId} userId={userId} editing={editing} onClose={onClose} />
      )}
    </Modal>
  );
}

function Form({ householdId, userId, editing, onClose }: Omit<Props, 'visible'>) {
  const theme = useTheme();
  const save = useSaveAsset(householdId, userId);
  const remove = useDeleteAsset(householdId);

  const groups = useAssetGroups(householdId);
  /** 고른 종류. 처음엔 수정 중인 자산의 종류, 새 자산이면 목록 첫 번째 */
  const [picked, setPicked] = useState<string | null>(editing?.group_id ?? null);
  const groupId = picked ?? groups.data?.[0]?.id ?? null;
  const group = groups.data?.find((g) => g.id === groupId);
  const [name, setName] = useState(editing?.name ?? '');
  const [digits, setDigits] = useState(editing ? String(Math.abs(editing.amount)) : '');
  const [negative, setNegative] = useState((editing?.amount ?? 0) < 0);
  const [memo, setMemo] = useState(editing?.memo ?? '');
  // 소유: null 이면 공통, 아니면 그 구성원 개인 것
  const [owner, setOwner] = useState<string | null>(editing?.owner_id ?? null);
  const members = useMembers(householdId);

  const amount = (digits === '' ? 0 : Number(digits)) * (negative ? -1 : 1);
  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;

  function confirmDelete() {
    if (!editing) return;
    Alert.alert(`'${editing.name}' 을(를) 지울까요?`, '지우면 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: () => remove.mutate(editing.id, { onSuccess: onClose }),
      },
    ]);
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <View style={styles.header}>
            <ThemedText style={styles.title}>{editing ? '자산 수정' : '자산 추가'}</ThemedText>
            {/* 내역 추가 화면과 같은 X 닫기 */}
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
            <Field label="그룹">
              <ChipRow>
                {(groups.data ?? []).map((g) => (
                  <Chip
                    key={g.id}
                    label={g.name}
                    selected={groupId === g.id}
                    onPress={() => setPicked(g.id)}
                  />
                ))}
              </ChipRow>
            </Field>

            <Field label="소유">
              <ChipRow>
                <Chip label="공동" selected={owner === null} onPress={() => setOwner(null)} />
                {(members.data ?? []).map((m) => (
                  <Chip
                    key={m.user_id}
                    label={memberName(members.data, m.user_id)}
                    selected={owner === m.user_id}
                    onPress={() => setOwner(m.user_id)}
                  />
                ))}
              </ChipRow>
            </Field>

            <Field label="이름">
              <TextField
                value={name}
                onChangeText={setName}
                placeholder="예: 국민은행 월급통장"
                maxLength={30}
                autoFocus={!editing}
              />
            </Field>

            <Field
              label={
                group?.icon === 'card' ? '갚을 카드값' : group?.debt ? '남은 대출금' : '현재 금액'
              }>
              {/* - 키가 있는 키보드면 맨 앞에 - 를 쳐서 마이너스 금액을 넣을 수 있다 */}
              <TextField
                value={
                  digits === ''
                    ? negative
                      ? '-'
                      : ''
                    : `${negative ? '-' : ''}${formatWon(Math.abs(amount))}`
                }
                onChangeText={(text) => {
                  setNegative(text.trim().startsWith('-'));
                  setDigits(
                    text
                      .replace(/\D/g, '')
                      .replace(/^0+(?=\d)/, '')
                      .slice(0, 13),
                  );
                }}
                placeholder="0"
                keyboardType="numeric"
                suffix="원"
              />
            </Field>

            <Field label="메모">
              <TextField value={memo} onChangeText={setMemo} placeholder="선택" maxLength={100} />
            </Field>

            {error && (
              <ThemedText type="small" style={styles.error}>
                {error.message}
              </ThemedText>
            )}
          </ScrollView>

          {/* 맨 아래 고정 버튼 (키패드가 올라오면 같이 올라온다): 고칠 때는 삭제 | 저장 */}
          <View style={styles.footer}>
            {editing && (
              <View style={styles.footerSide}>
                <Button label="삭제" variant="danger" disabled={busy} onPress={confirmDelete} />
              </View>
            )}
            <View style={styles.footerMain}>
              <Button
                label={save.isPending ? '저장 중…' : '저장'}
                disabled={busy || groupId === null || name.trim().length === 0 || digits === ''}
                onPress={() =>
                  save.mutate(
                    {
                      id: editing?.id,
                      group_id: groupId ?? '',
                      name,
                      amount,
                      memo,
                      owner_id: owner,
                    },
                    { onSuccess: onClose },
                  )
                }
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  title: {
    fontSize: 20,
    fontWeight: 600,
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  error: {
    textAlign: 'center',
    color: '#D93025',
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: Spacing.three,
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
