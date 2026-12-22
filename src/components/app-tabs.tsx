import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { useCurrent } from '@/features/household/use-current';

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  // 로그인하고 가계부가 정해지기 전(시작 화면·첫 가계부 만들기)에는 하단 탭을 숨긴다
  const ready = useCurrent().status === 'ready';

  return (
    <NativeTabs
      hidden={!ready}
      backgroundColor={colors.background}
      indicatorColor="transparent"
      // 탭이 넷이어도 고르지 않은 탭 글씨까지 늘 보이게
      labelVisibilityMode="labeled"
      tintColor={colors.primary}
      iconColor={{ default: colors.textSecondary, selected: colors.primary }}
      labelStyle={{
        default: { color: colors.textSecondary, fontSize: 11 },
        selected: { color: colors.primary, fontSize: 11, fontWeight: 600 },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>가계부</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="book_4" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="assets">
        <NativeTabs.Trigger.Label>자산</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="savings" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="stats">
        <NativeTabs.Trigger.Label>통계</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="pie_chart" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="budget">
        <NativeTabs.Trigger.Label>예산</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="account_balance_wallet" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>설정</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
