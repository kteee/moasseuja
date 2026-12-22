import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { TabBarDivider } from '@/components/ui/tab-bar-divider';
import { MaxContentWidth } from '@/constants/theme';
import { StatsBoard } from '@/features/stats/stats-board';
import { Gate } from '@/features/auth/gate';

/** 통계 탭: 분류별·월별·사람별 수입과 지출. */
export default function StatsScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <Gate>
          {({ session, household, households }) => (
            <StatsBoard household={household} households={households} userId={session.user.id} />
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
