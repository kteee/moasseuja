import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { TabBarDivider } from '@/components/ui/tab-bar-divider';
import { MaxContentWidth } from '@/constants/theme';
import { Gate } from '@/features/auth/gate';
import { Ledger } from '@/features/transactions/ledger';

/** 홈 탭: 이번 달 요약과 내역. */
export default function HomeScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <Gate>
          {({ session, household, households }) => (
            <Ledger household={household} households={households} userId={session.user.id} />
          )}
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
