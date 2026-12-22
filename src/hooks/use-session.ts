import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

/** 현재 로그인 세션. loading 이 true 인 동안은 저장된 세션을 아직 읽는 중이다. */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 구독하면 저장돼 있던 세션이 INITIAL_SESSION 이벤트로 먼저 한 번 들어온다.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return { session, loading };
}
