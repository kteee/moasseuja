import type { Session } from '@supabase/supabase-js';
import { type ReactNode, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import type { Household } from '@/features/household/api';
import { HouseholdOnboarding } from '@/features/household/onboarding';
import { useCurrent } from '@/features/household/use-current';
import { signInWithPassword, signInWithProvider, signOut } from '@/lib/auth';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { isSupabaseConfigured } from '@/lib/supabase';

type Ready = { session: Session; household: Household; households: Household[] };

/**
 * 로그인과 가구가 모두 준비됐을 때만 children 을 그린다.
 * 그 전에는 로그인 버튼이나 가구 만들기 화면을 대신 보여준다.
 */
export function Gate({ children }: { children: (ready: Ready) => ReactNode }) {
  const current = useCurrent();
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [testLogin, setTestLogin] = useState(false);

  if (current.status === 'ready') {
    return (
      <>
        {children({
          session: current.session,
          household: current.household,
          households: current.households,
        })}
      </>
    );
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setAuthError(null);
    try {
      const result = await action();
      if (result === 'cancelled') setAuthError('로그인 창이 완료 전에 닫혔어요');
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      <ThemedView style={styles.hero}>
        <Image
          source={require('@/assets/images/icon.png')}
          style={styles.logo}
          accessibilityIgnoresInvertColors
        />
        <ThemedText style={styles.appName}>모아쓰자</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          함께 쓰는 공유 가계부
        </ThemedText>
      </ThemedView>

      {!isSupabaseConfigured && (
        <ThemedText type="small" style={styles.error}>
          .env.local 에 Supabase 주소와 키를 넣어주세요
        </ThemedText>
      )}

      {current.status === 'loading' && (
        <ActivityIndicator
          size="small"
          color={theme.primary}
          accessibilityLabel="불러오는 중"
          style={styles.loading}
        />
      )}

      {current.status === 'signed-out' && (
        <>
          {!testLogin && (
            <GoogleButton
              disabled={busy || !isSupabaseConfigured}
              onPress={() => run(() => signInWithProvider('google'))}
            />
          )}
          <TestAccountLogin
            open={testLogin}
            onOpenChange={(open) => {
              setTestLogin(open);
              setAuthError(null);
            }}
            disabled={busy || !isSupabaseConfigured}
            onSubmit={(id, password) => run(() => signInWithPassword(id, password))}
          />
        </>
      )}

      {current.status === 'no-household' && (
        <HouseholdOnboarding userId={current.session.user.id} />
      )}

      {current.status === 'error' && (
        <ThemedText type="small" style={styles.error}>
          {current.message}
        </ThemedText>
      )}

      {(current.status === 'no-household' || current.status === 'error') && (
        <>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {current.session.user.email}
          </ThemedText>
          <Button
            label="로그아웃"
            variant="secondary"
            disabled={busy}
            onPress={() => run(signOut)}
          />
        </>
      )}

      {authError && (
        <ThemedText type="small" style={styles.error}>
          {authError}
        </ThemedText>
      )}
    </ScrollView>
  );
}

/** 테스트 계정 로그인: 아이디·비밀번호 칸. 가입은 없고 미리 만들어 둔 계정만 들어올 수 있다. */
function TestAccountLogin({
  open,
  onOpenChange,
  disabled,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled: boolean;
  onSubmit: (id: string, password: string) => void;
}) {
  const isDark = useColorScheme() === 'dark';
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const filled = id.trim().length > 0 && password.length > 0;
  const submit = () => {
    if (filled && !disabled) onSubmit(id, password);
  };

  // 처음에는 버튼만 보이고, 누르면 아이디·비밀번호 칸이 열린다.
  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onOpenChange(true)}
        style={({ pressed }) => [
          styles.google,
          styles.testButton,
          isDark ? styles.googleDark : styles.googleLight,
          { opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        ]}>
        <ThemedText style={[styles.googleText, { color: isDark ? '#E3E3E3' : '#1F1F1F' }]}>
          테스트 계정 로그인
        </ThemedText>
      </Pressable>
    );
  }

  return (
    <View style={styles.testLogin}>
      <TextField
        autoFocus
        value={id}
        onChangeText={setId}
        placeholder="아이디"
        accessibilityLabel="아이디"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        returnKeyType="next"
      />
      <TextField
        value={password}
        onChangeText={setPassword}
        placeholder="비밀번호"
        accessibilityLabel="비밀번호"
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <Button label="로그인" disabled={disabled || !filled} onPress={submit} />
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => onOpenChange(false)}
        style={styles.testLoginClose}>
        <ThemedText type="small" themeColor="textSecondary">
          취소
        </ThemedText>
      </Pressable>
    </View>
  );
}

/** 구글 로그인 버튼: 구글 브랜드 가이드의 흰(다크 모드는 검은) 버튼 + 컬러 G 로고 */
function GoogleButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const isDark = useColorScheme() === 'dark';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Google로 시작하기"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.google,
        isDark ? styles.googleDark : styles.googleLight,
        { opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}>
      <Image source={require('@/assets/images/google-g.png')} style={styles.googleLogo} />
      <ThemedText style={[styles.googleText, { color: isDark ? '#E3E3E3' : '#1F1F1F' }]}>
        Google로 시작하기
      </ThemedText>
      <View style={styles.googleLogo} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.five,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.five,
  },
  center: {
    textAlign: 'center',
  },
  loading: {
    marginTop: Spacing.two,
  },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 42,
    marginBottom: Spacing.two,
  },
  appName: {
    fontSize: 26,
    lineHeight: 34,
    fontWeight: 700,
  },
  testButton: {
    justifyContent: 'center',
  },
  testLogin: {
    gap: Spacing.two,
  },
  testLoginClose: {
    alignSelf: 'center',
    paddingVertical: Spacing.one,
  },
  google: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
  },
  googleLight: {
    backgroundColor: '#FFFFFF',
    borderColor: '#747775',
  },
  googleDark: {
    backgroundColor: '#131314',
    borderColor: '#8E918F',
  },
  googleLogo: {
    width: 20,
    height: 20,
  },
  googleText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 500,
  },
  error: {
    textAlign: 'center',
    color: '#D93025',
  },
});
