import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import {
  type Household,
  memberName,
  useCreateHousehold,
  useCreateInvite,
  useDeleteHousehold,
  useLeaveHousehold,
  useInvite,
  useMembers,
  useMyHouseholds,
  useRemoveMember,
  useRenameHousehold,
  useSelectHousehold,
} from '@/features/household/api';
import { HouseholdPicker } from '@/features/household/household-picker';
import { GroupTitle, Initial, MenuRow } from '@/features/settings/menu-parts';
import { useTheme } from '@/hooks/use-theme';

function formatDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 설정 > 가계부 설정: 가계부 이름, 구성원, 초대 코드, 다른 가계부, 삭제·탈퇴. 설정 메뉴와 같은 줄 모양. */
export function HouseholdHome({ household, userId }: { household: Household; userId: string }) {
  const theme = useTheme();
  const members = useMembers(household.id);
  const invite = useInvite(household.id);
  const createInvite = useCreateInvite(household.id);
  const households = useMyHouseholds(userId);
  const selectHousehold = useSelectHousehold(userId);
  const createHousehold = useCreateHousehold(userId);
  const renameHousehold = useRenameHousehold(userId, household.id);
  const deleteHousehold = useDeleteHousehold(userId);
  const leaveHousehold = useLeaveHousehold(userId);
  const removeMember = useRemoveMember(household.id);

  // 관리자만: 다른 멤버를 눌러 내보내기
  const confirmRemove = (memberId: string, name: string) => {
    Alert.alert(
      `${name} 님을 내보낼까요?`,
      '다시 들어오려면 초대 코드를 새로 받아야 해요. 적은 내역은 가계부에 남아요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '내보내기', style: 'destructive', onPress: () => removeMember.mutate(memberId) },
      ],
    );
  };
  // 내가 만든 가계부만 이름 바꾸기·삭제. 참여한 가계부는 보기만
  const isOwner = household.role === 'owner';
  /** null 이면 이름을 고치는 중이 아니다 */
  const [nameDraft, setNameDraft] = useState<string | null>(null);

  // 지우거나 나간 뒤 남은 가계부 중 첫 번째로 (없으면 처음 화면으로)
  const moveToRest = async () => {
    const rest = (households.data ?? []).filter((h) => h.id !== household.id);
    if (rest[0]) await selectHousehold(rest[0].id);
  };

  const confirmLeave = () => {
    Alert.alert(
      `'${household.name}' 가계부에서 나갈까요?`,
      '다시 들어오려면 초대 코드를 새로 받아야 해요. 내가 적은 내역은 가계부에 남아요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '탈퇴',
          style: 'destructive',
          onPress: () => leaveHousehold.mutate(household.id, { onSuccess: moveToRest }),
        },
      ],
    );
  };

  const confirmDelete = () => {
    Alert.alert(
      `'${household.name}' 가계부를 삭제할까요?`,
      '내역·자산·분류가 모두 지워지고 되돌릴 수 없어요. 같이 쓰는 사람도 더 이상 볼 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () =>
            deleteHousehold.mutate(household.id, {
              onSuccess: moveToRest,
            }),
        },
      ],
    );
  };
  const [picking, setPicking] = useState(false);
  const [inviting, setInviting] = useState(false);
  /** null 이면 새 가계부를 만드는 중이 아니다 */
  const [newName, setNewName] = useState<string | null>(null);

  const error =
    members.error ??
    invite.error ??
    createInvite.error ??
    deleteHousehold.error ??
    leaveHousehold.error ??
    removeMember.error;

  return (
    <View>
      <GroupTitle title="현재 가계부" first />
      <MenuRow
        title="이름"
        value={household.name}
        onPress={isOwner ? () => setNameDraft(household.name) : undefined}
      />

      {/* 관리자는 다른 멤버 오른쪽 아이콘을 눌러 내보낼 수 있다 */}
      <GroupTitle title={members.data ? `구성원 ${members.data.length}명` : '구성원'} />
      {members.data?.map((m) => {
        const mine = m.user_id === userId;
        const name = memberName(members.data, m.user_id);
        return (
          <MenuRow
            key={m.user_id}
            left={<Initial name={name} />}
            title={mine ? `${name} (나)` : name}
            value={m.role === 'owner' ? '관리자' : '참여'}
            right={
              isOwner && !mine ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${name} 내보내기`}
                  hitSlop={8}
                  onPress={() => confirmRemove(m.user_id, name)}
                  style={({ pressed }) => [
                    styles.removeButton,
                    { backgroundColor: theme.expenseSoft, opacity: pressed ? 0.6 : 1 },
                  ]}>
                  <ThemedText style={[styles.removeText, { color: theme.expense }]}>
                    삭제
                  </ThemedText>
                </Pressable>
              ) : undefined
            }
          />
        );
      })}
      {/* 누르면 초대 코드 시트. 쓸 수 있는 코드가 없으면 그때 새로 만든다 */}
      <MenuRow
        icon={{ ios: 'person.badge.plus', android: 'person_add' }}
        title="멤버 초대하기"
        onPress={() => {
          if (!invite.data && !createInvite.isPending) createInvite.mutate();
          setInviting(true);
        }}
      />

      {/* 가계부 관리: 새로 만들기 → 변경 → 현재 가계부 삭제(관리자)·탈퇴(참여자) */}
      <GroupTitle title="가계부 관리" />
      <MenuRow
        icon={{ ios: 'plus', android: 'add' }}
        title="새 가계부 만들기"
        onPress={() => setNewName('')}
      />
      <MenuRow
        icon={{ ios: 'arrow.left.arrow.right', android: 'swap_horiz' }}
        title="가계부 변경"
        value={households.data ? `${households.data.length}개` : undefined}
        onPress={() => setPicking(true)}
      />
      {isOwner ? (
        <MenuRow
          icon={{ ios: 'trash', android: 'delete' }}
          title={deleteHousehold.isPending ? '삭제 중…' : '현재 가계부 삭제'}
          danger
          onPress={deleteHousehold.isPending ? undefined : confirmDelete}
        />
      ) : (
        <MenuRow
          icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }}
          title={leaveHousehold.isPending ? '나가는 중…' : '현재 가계부 탈퇴'}
          danger
          onPress={leaveHousehold.isPending ? undefined : confirmLeave}
        />
      )}

      {error && (
        <ThemedText style={[styles.error, { color: theme.expense }]}>{error.message}</ThemedText>
      )}

      {inviting && (
        <BottomSheet title="멤버 초대하기" onClose={() => setInviting(false)}>
          {() => (
            <View style={styles.sheet}>
              <View style={[styles.codeBox, { backgroundColor: theme.backgroundSubtle }]}>
                <ThemedText selectable style={styles.code}>
                  {invite.data?.code ?? '········'}
                </ThemedText>
              </View>
              {invite.data && (
                <View style={styles.infoRow}>
                  <SymbolView
                    name={{ ios: 'exclamationmark.circle', android: 'error', web: 'error' }}
                    size={14}
                    tintColor={theme.textSecondary}
                  />
                  <ThemedText themeColor="textSecondary" style={styles.infoText}>
                    이 초대 코드는 {formatDate(invite.data.expires_at)}까지 유효합니다.
                  </ThemedText>
                </View>
              )}
              {createInvite.error && (
                <ThemedText style={[styles.error, { color: theme.expense }]}>
                  {createInvite.error.message}
                </ThemedText>
              )}
              {/* 폰 공유창: 카카오톡·문자 등으로 초대 문구와 코드를 보낸다 */}
              <Button
                label={invite.data ? '공유하기' : '코드 만드는 중…'}
                disabled={!invite.data}
                onPress={() => {
                  if (!invite.data) return;
                  Share.share({
                    message: `모아쓰자 '${household.name}' 가계부에 초대해요.\n앱에서 초대 코드를 입력해 주세요.\n초대 코드: ${invite.data.code}`,
                  }).catch(() => {});
                }}
              />
            </View>
          )}
        </BottomSheet>
      )}

      {nameDraft !== null && (
        <BottomSheet
          title="가계부 이름 바꾸기"
          onClose={() => {
            renameHousehold.reset();
            setNameDraft(null);
          }}>
          {(close) => (
            <View style={styles.sheet}>
              <TextField
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="가계부 이름"
                maxLength={30}
                autoFocus
                editable={!renameHousehold.isPending}
              />
              {renameHousehold.error && (
                <ThemedText style={[styles.error, { color: theme.expense }]}>
                  {renameHousehold.error.message}
                </ThemedText>
              )}
              <Button
                label={renameHousehold.isPending ? '저장 중…' : '저장'}
                disabled={renameHousehold.isPending || nameDraft.trim().length === 0}
                onPress={() => renameHousehold.mutate(nameDraft, { onSuccess: close })}
              />
            </View>
          )}
        </BottomSheet>
      )}

      <HouseholdPicker
        visible={picking}
        userId={userId}
        current={household}
        households={households.data ?? [household]}
        onClose={() => setPicking(false)}
      />

      {newName !== null && (
        <BottomSheet
          title="새 가계부 만들기"
          onClose={() => {
            createHousehold.reset();
            setNewName(null);
          }}>
          {(close) => (
            <View style={styles.sheet}>
              <TextField
                value={newName}
                onChangeText={setNewName}
                placeholder="가계부 이름 (예: 우리집)"
                maxLength={30}
                autoFocus
                editable={!createHousehold.isPending}
              />
              {createHousehold.error && (
                <ThemedText style={[styles.error, { color: theme.expense }]}>
                  {createHousehold.error.message}
                </ThemedText>
              )}
              {/* 만들면 바로 그 가계부로 바꾼다 */}
              <Button
                label={createHousehold.isPending ? '만드는 중…' : '만들기'}
                disabled={createHousehold.isPending || newName.trim().length === 0}
                onPress={() =>
                  createHousehold.mutate(newName, {
                    onSuccess: async (id) => {
                      if (id) await selectHousehold(id);
                      close();
                    },
                  })
                }
              />
            </View>
          )}
        </BottomSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  codeBox: {
    alignItems: 'center',
    paddingVertical: 18,
    borderRadius: 12,
  },
  code: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: 700,
    letterSpacing: 4,
  },
  removeButton: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  removeText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 600,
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
  sheet: {
    gap: 12,
  },
  error: {
    textAlign: 'center',
    paddingTop: 12,
  },
});
