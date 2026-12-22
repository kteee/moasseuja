import type { Provider } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/** 로그인 뒤 브라우저가 앱으로 돌아올 주소. 앱에서는 moasseuja://auth/callback 이 된다. */
const redirectTo = Linking.createURL('auth/callback');

export type SignInResult = 'signed-in' | 'cancelled';

/**
 * 브라우저 창을 띄워 로그인한다. 카카오도 provider 만 바꾸면 같은 길로 붙는다.
 * 실패하면 Error 를 던진다.
 */
export async function signInWithProvider(provider: Provider): Promise<SignInResult> {
  if (Platform.OS === 'web') {
    // 웹은 페이지가 통째로 이동했다가 돌아오고, 돌아온 주소의 code 는 supabase 가 알아서 처리한다.
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw error;
    return 'signed-in';
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return 'cancelled';

  const { queryParams } = Linking.parse(result.url);
  const failure = queryParams?.error_description ?? queryParams?.error;
  if (failure) throw new Error(String(failure));

  const code = queryParams?.code;
  if (typeof code !== 'string') throw new Error('로그인 응답에 code 가 없습니다');

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return 'signed-in';
}

/** 테스트 계정 아이디 뒤에 붙는 주소. 아이디 "test" 는 Supabase 에 test@moja.test 로 등록한다. */
const TEST_ACCOUNT_DOMAIN = 'moja.test';

/** 테스트 계정인지. 테스트 계정은 여러 사람이 같이 쓰므로 회원 탈퇴를 막는다. */
export function isTestAccount(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${TEST_ACCOUNT_DOMAIN}`);
}

/**
 * 아이디·비밀번호 로그인. 가입 화면이 없어서, Supabase 대시보드에서 미리 만들어 둔 테스트 계정만 들어올 수 있다.
 * 실패하면 Error 를 던진다.
 */
export async function signInWithPassword(id: string, password: string): Promise<SignInResult> {
  const trimmed = id.trim();
  const email = trimmed.includes('@') ? trimmed : `${trimmed}@${TEST_ACCOUNT_DOMAIN}`;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === 'invalid_credentials') {
      throw new Error('아이디 또는 비밀번호가 올바르지 않습니다');
    }
    throw error;
  }
  return 'signed-in';
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/**
 * 회원 탈퇴: 혼자 쓰는 가계부는 지우고, 같이 쓰는 가계부의 관리자는 넘기고, 계정을 지운 뒤 로그아웃한다.
 * (서버 함수 delete_my_account 가 한 번에 처리한다.)
 */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  // 계정이 지워져도 폰에 남은 로그인 정보는 지운다
  await supabase.auth.signOut({ scope: 'local' });
}
