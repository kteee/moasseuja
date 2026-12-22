import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { toDateString } from '@/lib/format';
import { supabase } from '@/lib/supabase';

/** 예산 한 줄: 이 달부터 적용되는 금액. category_id 가 null 이면 가계부 전체 예산. */
export type BudgetRow = {
  category_id: string | null;
  /** "YYYY-MM-01" */
  effective_from: string;
  amount: number;
};

const keys = {
  all: (householdId: string) => ['budgets', householdId] as const,
};

/** 가계부의 예산 기록 전부 (몇 줄 안 된다). 달별 금액은 budgetFor 로 계산한다. */
export function useBudgets(householdId: string) {
  return useQuery({
    queryKey: keys.all(householdId),
    queryFn: async (): Promise<BudgetRow[]> => {
      const { data, error } = await supabase
        .from('budgets')
        .select('category_id, effective_from, amount')
        .eq('household_id', householdId)
        .order('effective_from');
      if (error) throw error;
      return data as BudgetRow[];
    },
  });
}

/** 그 달 1일 "YYYY-MM-01" */
export function monthStart(d: Date) {
  return toDateString(new Date(d.getFullYear(), d.getMonth(), 1));
}

/**
 * 그 달에 적용되는 예산. 그 달 이전(포함)에 정한 것 중 가장 최근 것.
 * 정한 적이 없거나 0 이면 null (예산 없음).
 */
export function budgetFor(rows: BudgetRow[] | undefined, categoryId: string | null, month: Date) {
  const from = monthStart(month);
  let found: BudgetRow | undefined;
  for (const r of rows ?? []) {
    if (r.category_id !== categoryId || r.effective_from > from) continue;
    if (!found || r.effective_from > found.effective_from) found = r;
  }
  return found && found.amount > 0 ? found.amount : null;
}

/** 예산 정하기 (그 달부터). 0 이면 그 달부터 예산 없음. */
export function useSetBudget(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { categoryId: string | null; month: Date; amount: number }) => {
      const { error } = await supabase.rpc('set_budget', {
        p_household_id: householdId,
        p_category_id: input.categoryId,
        p_month: monthStart(input.month),
        p_amount: input.amount,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(householdId) }),
  });
}
