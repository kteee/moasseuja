import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { NotificationSync } from '@/features/card-notifications/notification-sync';
import { RealtimeSync } from '@/features/household/realtime-sync';
import { restoreThemeMode } from '@/lib/appearance';
import { queryClient } from '@/lib/query-client';

SplashScreen.preventAutoHideAsync();
// 설정에서 고른 화면 모드(밝게·어둡게)를 되살린다
restoreThemeMode();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    // 손짓(달 넘기기 등)을 화면 쪽에서 처리하려면 맨 바깥에 있어야 한다
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        {/* 밝은 화면에서는 어두운 상태바 아이콘, 어두운 화면에서는 밝은 아이콘 */}
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        <RealtimeSync />
        <NotificationSync />
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <AnimatedSplashOverlay />
          <AppTabs />
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
