import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { TabBarDivider } from '@/components/ui/tab-bar-divider';
import { MaxContentWidth } from '@/constants/theme';
import { BudgetBoard } from '@/features/budget/budget-board';
import { Gate } from '@/features/auth/gate';

/** 예산 탭: 전체 월 예산과 지출 분류별 예산. */
export default function BudgetScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <Gate>
          {({ session, household, households }) => (
            <BudgetBoard household={household} households={households} userId={session.user.id} />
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
