import type { Session } from '@supabase/supabase-js';

import { type Household, useMyHouseholds, useSelectedHouseholdId } from '@/features/household/api';
import { useSession } from '@/hooks/use-session';

export type CurrentState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'error'; message: string; session: Session }
  | { status: 'no-household'; session: Session }
  | { status: 'ready'; session: Session; household: Household; households: Household[] };

/** 지금 이 사람이 어디까지 와 있는지: 로그인 전 / 가구 없음 / 가계부 사용 가능. */
export function useCurrent(): CurrentState {
  const { session, loading } = useSession();
  const households = useMyHouseholds(session?.user.id);
  const selected = useSelectedHouseholdId(session?.user.id);

  if (loading) return { status: 'loading' };
  if (!session) return { status: 'signed-out' };
  if (households.isPending || selected.isPending) return { status: 'loading' };
  if (households.isError) return { status: 'error', message: households.error.message, session };
  const list = households.data;
  if (list.length === 0) return { status: 'no-household', session };
  // 고른 가계부가 없거나 더는 속해 있지 않으면 맨 처음 가계부로 연다.
  const household = list.find((h) => h.id === selected.data) ?? list[0];
  return { status: 'ready', session, household, households: list };
}
