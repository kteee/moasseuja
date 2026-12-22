import { useQuery } from '@tanstack/react-query';

import type { Kind } from '@/features/transactions/api';
import { addMonths, toDateString } from '@/lib/format';
import { supabase } from '@/lib/supabase';

/** 통계에 쓰는 내역 한 줄. 이체는 수입·지출이 아니라서 빼고 가져온다. */
export type StatRow = {
  kind: Kind;
  amount: number;
  /** "YYYY-MM-DD" */
  occurred_on: string;
  category_id: string | null;
  created_by: string;
};

/** 한 번에 가져오는 줄 수 (Supabase 기본 상한) */
const PAGE = 1000;

/**
 * month 를 마지막 달로 하는 months 개월 동안의 수입·지출 내역.
 * 캐시 키가 'transactions' 로 시작해서 내역을 고치면 같이 새로 불러온다.
 */
export function useStatRows(householdId: string, month: Date, months: number) {
  const from = toDateString(addMonths(month, -(months - 1)));
  const to = toDateString(addMonths(month, 1));

  return useQuery({
    queryKey: ['transactions', householdId, 'stats', from, to] as const,
    queryFn: async (): Promise<StatRow[]> => {
      const rows: StatRow[] = [];
      // 내역이 많아도 다 받도록 1000줄씩 나눠 받는다
      for (let start = 0; ; start += PAGE) {
        const { data, error } = await supabase
          .from('transactions')
          .select('kind, amount, occurred_on, category_id, created_by')
          .eq('household_id', householdId)
          .eq('status', 'confirmed')
          .in('kind', ['expense', 'income'])
          .gte('occurred_on', from)
          .lt('occurred_on', to)
          .order('occurred_on')
          .order('id')
          .range(start, start + PAGE - 1);
        if (error) throw error;
        rows.push(...(data as StatRow[]));
        if (data.length < PAGE) break;
      }
      return rows;
    },
  });
}
