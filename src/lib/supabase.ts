import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** .env.local 에 값이 채워졌는지. 안 채워졌으면 화면에서 안내만 하고 요청은 보내지 않는다. */
export const isSupabaseConfigured = Boolean(url && key);

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing-key', {
  auth: {
    // 웹은 기본 localStorage, 앱은 AsyncStorage 에 로그인 세션을 보관한다.
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    // 로그인 뒤 주소에 토큰 대신 일회용 code 만 실려 온다.
    flowType: 'pkce',
    // 웹은 돌아온 주소의 code 를 자동 처리, 앱은 src/lib/auth.ts 에서 직접 처리.
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// 앱이 화면에 떠 있을 때만 토큰을 자동 갱신한다.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
