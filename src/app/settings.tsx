import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { TabBarDivider } from '@/components/ui/tab-bar-divider';
import { MaxContentWidth } from '@/constants/theme';
import { Gate } from '@/features/auth/gate';
import { SettingsMenu } from '@/features/settings/settings-menu';

/** 설정 탭: 내 정보와 묶음별 메뉴 (가계부 설정, 수입·지출 분류 관리, 카드 알림, 로그아웃). */
export default function SettingsScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <Gate>
          {({ session, household }) => <SettingsMenu session={session} household={household} />}
        </Gate>
      </SafeAreaView>
      <TabBarDivider />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    maxWidth: MaxContentWidth,
  },
});
