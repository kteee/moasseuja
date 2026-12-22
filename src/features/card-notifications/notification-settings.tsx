import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { CardNotifications } from '@/features/card-notifications/native';
import { GroupTitle, MenuRow, SIDE } from '@/features/settings/menu-parts';

/** 이 폰에서 카드 알림 읽기를 쓸 수 있는지 (안드로이드 개발 빌드만) */
export const notificationsAvailable = CardNotifications !== null && CardNotifications !== undefined;

/** 알림 접근이 켜져 있는지. 폰 설정에 다녀오면 다시 확인한다. */
export function useNotificationEnabled() {
  const [enabled, setEnabled] = useState(() => CardNotifications?.isEnabled() ?? false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setEnabled(CardNotifications?.isEnabled() ?? false);
    });
    return () => sub.remove();
  }, []);
  return enabled;
}

/** 설정 > 카드 알림 자동 입력: 상태, 무엇을 읽는지, 알림 접근 설정 열기. */
export function NotificationSettings() {
  const enabled = useNotificationEnabled();

  if (!CardNotifications) return null;

  return (
    <View>
      <GroupTitle title="상태" first />
      <MenuRow title="카드 알림 자동 입력" value={enabled ? '켜짐' : '꺼짐'} />

      <GroupTitle title="동작 방식" />
      <View style={styles.body}>
        <ThemedText themeColor="textSoft" style={styles.text}>
          카드사·은행·간편결제 앱의 결제 알림을 읽어 알림 내역에 모아 둡니다. 알림 내역에서 내용을
          확인하고 등록하면 가계부에 기록됩니다.
        </ThemedText>
        <ThemedText themeColor="textSoft" style={styles.text}>
          금액과 결제 관련 문구가 포함된 알림만 읽으며, 그 밖의 앱 알림과 문자 메시지는 읽지
          않습니다.
        </ThemedText>
        <ThemedText themeColor="textSoft" style={styles.text}>
          알림 원문은 이 기기에만 잠시 보관한 뒤 삭제하며, 금액·가맹점·일시만 가계부로 전송합니다.
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.text}>
          {enabled
            ? '이 기기로 수신되는 알림만 읽습니다. 다른 멤버의 결제를 기록하려면 해당 멤버의 기기에서도 설정해야 합니다. 알림이 누락되는 경우 기기 설정에서 모아쓰자의 배터리 사용을 "제한 없음"으로 변경해 주세요.'
            : '아래 버튼을 누르면 기기 설정이 열립니다. 목록에서 "모아쓰자"를 허용해 주세요.'}
        </ThemedText>
        <Button
          label={enabled ? '알림 접근 설정 열기 (끄기)' : '알림 접근 허용하러 가기'}
          variant={enabled ? 'secondary' : 'primary'}
          onPress={() => CardNotifications?.openSettings()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: 12,
    paddingHorizontal: SIDE,
    paddingTop: 8,
  },
  text: {
    fontSize: 14,
    lineHeight: 21,
  },
});
