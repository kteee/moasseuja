import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useCurrent } from '@/features/household/use-current';
import { supabase } from '@/lib/supabase';

/**
 * 같은 가구의 다른 사람이 데이터를 바꾸면 내 화면도 바로 갱신한다.
 * 서버는 "바뀌었다"는 신호만 보내고, 여기서는 해당 조회를 다시 하게 만든다.
 * 화면에 아무것도 그리지 않으며, 앱 전체에서 한 번만 두면 된다.
 */
export function RealtimeSync() {
  const current = useCurrent();
  const queryClient = useQueryClient();
  const householdId = current.status === 'ready' ? current.household.id : null;

  useEffect(() => {
    if (!householdId) return;
    let cancelled = false;

    const channel = supabase.channel(`household:${householdId}`, {
      config: { private: true },
    });

    channel.on('broadcast', { event: 'changed' }, ({ payload }) => {
      const table = (payload as { table?: string }).table;
      if (table === 'transactions') {
        queryClient.invalidateQueries({ queryKey: ['transactions', householdId] });
      } else if (table === 'assets' || table === 'asset_groups') {
        queryClient.invalidateQueries({ queryKey: ['assets', householdId] });
      } else if (table === 'budgets') {
        queryClient.invalidateQueries({ queryKey: ['budgets', householdId] });
      } else if (table === 'categories') {
        queryClient.invalidateQueries({ queryKey: ['categories', householdId] });
      } else {
        queryClient.invalidateQueries({ queryKey: ['household'] });
      }
    });

    // private 채널은 로그인 토큰을 먼저 실어야 구독이 허락된다.
    supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      channel.subscribe((status, err) => {
        if (__DEV__) console.log('[realtime]', status, err?.message ?? '');
      });
    });

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [householdId, queryClient]);

  return null;
}
