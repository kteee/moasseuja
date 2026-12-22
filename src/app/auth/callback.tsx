import { Redirect } from 'expo-router';

/**
 * 로그인 뒤 moasseuja://auth/callback 으로 돌아올 때 라우터가 이 주소를 화면으로도 열려고 한다.
 * 실제 처리는 src/lib/auth.ts 가 하므로 여기서는 홈으로 돌려보내기만 한다.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
