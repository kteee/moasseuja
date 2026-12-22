import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { TabBarDivider } from '@/components/ui/tab-bar-divider';
import { MaxContentWidth } from '@/constants/theme';
import { AssetBoard } from '@/features/assets/asset-board';
import { Gate } from '@/features/auth/gate';

/** 자산 탭: 순자산과 월별 변화. */
export default function AssetsScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <Gate>
          {({ session, household, households }) => (
            <AssetBoard household={household} households={households} userId={session.user.id} />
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
