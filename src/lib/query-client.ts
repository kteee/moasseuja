import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

// 앱이 다시 화면에 올라오면 오래된 조회를 새로 받는다.
// (앱이 뒤에 있는 동안 실시간 연결이 끊겨 놓친 변경을 여기서 따라잡는다)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    focusManager.setFocused(state === 'active');
  });
}
