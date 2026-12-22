import type { Session } from '@supabase/supabase-js';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { RowInset, RowRadius } from '@/constants/theme';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { AssetGroupScreen } from '@/features/assets/asset-group-manager';
import {
  NotificationSettings,
  notificationsAvailable,
  useNotificationEnabled,
} from '@/features/card-notifications/notification-settings';
import { type Household, memberName, useMembers, useSetNickname } from '@/features/household/api';
import { HouseholdHome } from '@/features/household/household-home';
import { GroupTitle, Initial, MenuRow, SIDE, SubScreen } from '@/features/settings/menu-parts';
import { CategoryScreen } from '@/features/transactions/category-manager';
import { useTheme } from '@/hooks/use-theme';
import { type ThemeMode, useThemeMode } from '@/lib/appearance';
import { deleteMyAccount, isTestAccount, signOut } from '@/lib/auth';

/** 메뉴를 눌러 여는 세부 화면 */
type Page = 'profile' | 'household' | 'categories' | 'assetGroups' | 'notifications';

const THEME_MODES: { mode: ThemeMode; label: string }[] = [
  { mode: 'system', label: '자동' },
  { mode: 'light', label: '라이트 모드' },
  { mode: 'dark', label: '다크 모드' },
];

/** 설정 탭: 맨 위 내 정보, 아래로 묶음별 메뉴. 메뉴를 누르면 세부 화면이 올라온다. */
function joinedOn(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export function SettingsMenu({ session, household }: { session: Session; household: Household }) {
  const theme = useTheme();
  const userId = session.user.id;
  const members = useMembers(household.id);
  const notificationsOn = useNotificationEnabled();
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useThemeMode();
  const [pickingTheme, setPickingTheme] = useState(false);
  const setNickname = useSetNickname(household.id);
  /** null 이면 닉네임을 고치는 중이 아니다 */
  const [nickDraft, setNickDraft] = useState<string | null>(null);

  const myName = memberName(members.data, userId) || '나';
  const close = () => setPage(null);

  const confirmSignOut = () =>
    Alert.alert('로그아웃할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        style: 'destructive',
        onPress: () => signOut().catch((e: Error) => setError(e.message)),
      },
    ]);

  const confirmDeleteAccount = () =>
    Alert.alert(
      '회원 탈퇴할까요?',
      '혼자 쓰는 가계부는 모두 지워지고, 같이 쓰는 가계부는 다른 멤버에게 관리자가 넘어가요. 같이 쓰는 가계부에 적은 내역은 남아요. 되돌릴 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '탈퇴',
          style: 'destructive',
          onPress: () => deleteMyAccount().catch((e: Error) => setError(e.message)),
        },
      ],
    );

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <ThemedText style={styles.pageTitle}>설정</ThemedText>
        </View>

        {/* 내 정보: 이름 첫 글자 동그라미 | 닉네임·이메일. 누르면 내 정보 화면 */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`내 정보, ${myName}`}
          onPress={() => setPage('profile')}
          style={({ pressed }) => [
            styles.profile,
            pressed && { backgroundColor: theme.backgroundElement },
          ]}>
          <Initial name={myName} size={52} />
          <View style={styles.flex}>
            <ThemedText numberOfLines={1} style={styles.profileName}>
              {myName}
            </ThemedText>
            <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.profileEmail}>
              {session.user.email ?? ''}
            </ThemedText>
          </View>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            size={20}
            tintColor={theme.textSecondary}
          />
        </Pressable>

        <GroupTitle title="가계부" />
        <MenuRow
          icon={{ ios: 'book', android: 'book_4' }}
          title="가계부 설정"
          value={household.name}
          onPress={() => setPage('household')}
        />
        <MenuRow
          icon={{ ios: 'square.grid.2x2', android: 'category' }}
          title="수입·지출 분류 관리"
          onPress={() => setPage('categories')}
        />
        <MenuRow
          icon={{ ios: 'building.columns', android: 'account_balance' }}
          title="자산 그룹 관리"
          onPress={() => setPage('assetGroups')}
        />

        {notificationsAvailable && (
          <>
            <GroupTitle title="자동 입력" />
            <MenuRow
              icon={{ ios: 'envelope', android: 'mail' }}
              title="카드 알림 자동 입력"
              value={notificationsOn ? '켜짐' : '꺼짐'}
              onPress={() => setPage('notifications')}
            />
          </>
        )}

        <GroupTitle title="화면" />
        <MenuRow
          icon={{ ios: 'paintpalette', android: 'palette' }}
          title="테마"
          value={THEME_MODES.find((t) => t.mode === themeMode)?.label}
          onPress={() => setPickingTheme(true)}
        />

        {error && <ThemedText style={[styles.error, { color: theme.expense }]}>{error}</ThemedText>}
      </ScrollView>

      <Modal visible={page !== null} animationType="slide" onRequestClose={close}>
        {page === 'household' && (
          <SubScreen title="가계부 설정" onClose={close}>
            <HouseholdHome household={household} userId={userId} />
          </SubScreen>
        )}
        {page === 'categories' && <CategoryScreen householdId={household.id} onClose={close} />}
        {page === 'assetGroups' && <AssetGroupScreen householdId={household.id} onClose={close} />}
        {page === 'profile' && (
          <SubScreen title="내 정보" onClose={close}>
            <View style={styles.profileHead}>
              <Initial name={myName} size={64} />
            </View>
            <GroupTitle title="기본 정보" />
            <MenuRow
              title="닉네임"
              value={myName}
              onPress={() => setNickDraft(myName === '나' ? '' : myName)}
            />
            <MenuRow title="이메일" value={session.user.email ?? ''} />
            <MenuRow title="가입일" value={joinedOn(session.user.created_at)} />

            <GroupTitle title="계정" />
            <MenuRow
              icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }}
              title="로그아웃"
              onPress={confirmSignOut}
            />
            {/* 테스트 계정은 여러 사람이 같이 쓰므로 탈퇴를 보여 주지 않는다 (서버에서도 막는다) */}
            {!isTestAccount(session.user.email) && (
              <MenuRow
                icon={{ ios: 'person.crop.circle.badge.xmark', android: 'person_remove' }}
                title="회원 탈퇴"
                danger
                onPress={confirmDeleteAccount}
              />
            )}
            {error && (
              <ThemedText style={[styles.error, { color: theme.expense }]}>{error}</ThemedText>
            )}
          </SubScreen>
        )}
        {page === 'notifications' && (
          <SubScreen title="카드 알림 자동 입력" onClose={close}>
            <NotificationSettings />
          </SubScreen>
        )}
      </Modal>

      {nickDraft !== null && (
        <BottomSheet
          title="닉네임 바꾸기"
          onClose={() => {
            setNickname.reset();
            setNickDraft(null);
          }}>
          {(closeSheet) => (
            <View style={styles.sheet}>
              <TextField
                value={nickDraft}
                onChangeText={setNickDraft}
                placeholder="닉네임 (1~12자)"
                maxLength={12}
                autoFocus
                editable={!setNickname.isPending}
              />
              {setNickname.error && (
                <ThemedText style={[styles.error, { color: theme.expense }]}>
                  {setNickname.error.message}
                </ThemedText>
              )}
              <Button
                label={setNickname.isPending ? '저장 중…' : '저장'}
                disabled={setNickname.isPending || nickDraft.trim().length === 0}
                onPress={() => setNickname.mutate(nickDraft, { onSuccess: closeSheet })}
              />
            </View>
          )}
        </BottomSheet>
      )}

      {/* 테마 고르기: 세 가지 중 하나, 고른 것에 체크 */}
      {pickingTheme && (
        <BottomSheet title="테마" onClose={() => setPickingTheme(false)}>
          {(closeSheet) => (
            <View>
              {THEME_MODES.map((t) => {
                const on = t.mode === themeMode;
                return (
                  <Pressable
                    key={t.mode}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      setThemeMode(t.mode);
                      closeSheet();
                    }}
                    style={styles.option}>
                    <ThemedText
                      style={[styles.optionText, on && { color: theme.primary, fontWeight: 600 }]}>
                      {t.label}
                    </ThemedText>
                    {on && (
                      <SymbolView
                        name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                        size={22}
                        tintColor={theme.primary}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </BottomSheet>
      )}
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
    paddingHorizontal: SIDE,
    paddingTop: 14,
    paddingBottom: 8,
  },
  pageTitle: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: 600,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: SIDE - RowInset,
    paddingVertical: 14,
    marginHorizontal: RowInset,
    borderRadius: RowRadius,
  },
  profileName: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: 600,
  },
  profileEmail: {
    fontSize: 13,
    lineHeight: 18,
  },
  sheet: {
    gap: 12,
  },
  profileHead: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 4,
  },
  error: {
    textAlign: 'center',
    paddingTop: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
  },
  optionText: {
    fontSize: 16,
    lineHeight: 22,
  },
});
