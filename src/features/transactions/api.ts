import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { addMonths, toDateString } from '@/lib/format';
import { supabase } from '@/lib/supabase';

/** 분류가 붙는 종류 */
export type Kind = 'expense' | 'income';
/** 내역의 종류. 이체는 수입·지출 합계에 넣지 않고 분류도 없다. */
export type TxKind = Kind | 'transfer';

/** parent_id 가 있으면 소분류(예: 식비 > 외식), 없으면 대분류 */
export type Category = { id: string; kind: Kind; name: string; parent_id: string | null };

/** 내역에 붙은 분류를 대분류·소분류로 풀어준다. 소분류가 아니면 sub 는 null. */
export function splitCategory(
  categories: Category[] | undefined,
  id: string | null,
): { main: string | null; sub: string | null } {
  const c = categories?.find((x) => x.id === id);
  if (!c) return { main: null, sub: null };
  if (!c.parent_id) return { main: c.name, sub: null };
  const parent = categories?.find((x) => x.id === c.parent_id);
  return { main: parent?.name ?? c.name, sub: parent ? c.name : null };
}

export type Transaction = {
  id: string;
  kind: TxKind;
  /** 원 단위 정수 */
  amount: number;
  /** "YYYY-MM-DD" */
  occurred_on: string;
  /** "HH:MM:SS". 예전 내역은 시간이 없을 수 있다 */
  occurred_time: string | null;
  /** 지출·수입은 쓴/받은 자산, 이체는 보내는 자산. 예전 내역은 비어 있을 수 있다 */
  asset_id: string | null;
  /** 이체에서 받는 자산. 비어 있으면 외부(내 자산 아님) */
  to_asset_id: string | null;
  merchant: string | null;
  memo: string | null;
  category_id: string | null;
  category_name: string | null;
  created_by: string;
};

export type NewTransaction = {
  kind: TxKind;
  amount: number;
  occurred_on: string;
  /** "HH:MM" */
  occurred_time: string | null;
  asset_id: string | null;
  to_asset_id: string | null;
  category_id: string | null;
  merchant: string;
  memo: string;
};

const keys = {
  all: (householdId: string) => ['transactions', householdId] as const,
  month: (householdId: string, monthStart: string) =>
    ['transactions', householdId, monthStart] as const,
  categories: (householdId: string) => ['categories', householdId] as const,
};

/**
 * 한 자산으로 month 달에 쓰고 받고 옮긴 확정 내역 (이체는 보낸 쪽·받은 쪽 둘 다). 최근 것이 위로.
 * 키가 ['transactions', householdId, ...] 아래라 내역을 고치면 같이 새로 불러온다.
 */
export function useAssetTransactions(householdId: string, assetId: string | null, month: Date) {
  const from = toDateString(new Date(month.getFullYear(), month.getMonth(), 1));
  const to = toDateString(addMonths(month, 1));
  return useQuery({
    queryKey: ['transactions', householdId, 'asset', assetId, from] as const,
    enabled: assetId !== null,
    queryFn: async (): Promise<Transaction[]> => {
      const { data, error } = await supabase
        .from('transactions')
        .select(
          'id, kind, amount, occurred_on, occurred_time, asset_id, to_asset_id, merchant, memo, category_id, created_by, categories ( name )',
        )
        .eq('household_id', householdId)
        .eq('status', 'confirmed')
        .or(`asset_id.eq.${assetId},to_asset_id.eq.${assetId}`)
        .gte('occurred_on', from)
        .lt('occurred_on', to)
        .order('occurred_on', { ascending: false })
        .order('occurred_time', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      type Row = Omit<Transaction, 'category_name'> & { categories: { name: string } | null };
      return (data as unknown as Row[]).map(({ categories, ...rest }) => ({
        ...rest,
        category_name: categories?.name ?? null,
      }));
    },
  });
}

/** month 가 속한 달의 거래 전부. 최근 날짜가 위로 온다. */
export function useMonthTransactions(householdId: string, month: Date) {
  const from = toDateString(new Date(month.getFullYear(), month.getMonth(), 1));
  const to = toDateString(addMonths(month, 1));

  return useQuery({
    queryKey: keys.month(householdId, from),
    queryFn: async (): Promise<Transaction[]> => {
      const { data, error } = await supabase
        .from('transactions')
        .select(
          'id, kind, amount, occurred_on, occurred_time, asset_id, to_asset_id, merchant, memo, category_id, created_by, categories ( name )',
        )
        .eq('household_id', householdId)
        .eq('status', 'confirmed')
        .gte('occurred_on', from)
        .lt('occurred_on', to)
        .order('occurred_on', { ascending: false })
        // 같은 날 안에서는 늦은 시간이 위로, 시간 없는 예전 내역은 아래로
        .order('occurred_time', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw error;

      // DB 타입을 아직 생성하지 않아 categories 가 배열로 추론되지만 실제로는 객체 하나다.
      type Row = Omit<Transaction, 'category_name'> & { categories: { name: string } | null };
      return (data as unknown as Row[]).map(({ categories, ...rest }) => ({
        ...rest,
        category_name: categories?.name ?? null,
      }));
    },
  });
}

/** 카드 알림에서 왔지만 해석이 애매해서 확인을 기다리는 내역. 달과 상관없이 전부. */
export function usePendingTransactions(householdId: string) {
  return useQuery({
    queryKey: [...keys.all(householdId), 'pending'] as const,
    queryFn: async (): Promise<Transaction[]> => {
      const { data, error } = await supabase
        .from('transactions')
        .select(
          'id, kind, amount, occurred_on, occurred_time, asset_id, to_asset_id, merchant, memo, category_id, created_by',
        )
        .eq('household_id', householdId)
        .eq('status', 'pending')
        .order('occurred_on', { ascending: false })
        // 같은 날 안에서는 늦은 시간이 위로, 시간 없는 예전 내역은 아래로
        .order('occurred_time', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as Omit<Transaction, 'category_name'>[]).map((t) => ({
        ...t,
        category_name: null,
      }));
    },
  });
}

export function useCategories(householdId: string) {
  return useQuery({
    queryKey: keys.categories(householdId),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, kind, name, parent_id')
        .eq('household_id', householdId)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      return data as Category[];
    },
  });
}

/** 같은 이름의 분류가 이미 있을 때 DB 가 주는 오류를 읽기 쉬운 말로 바꾼다. */
function categoryError(error: { code?: string; message: string }) {
  return new Error(error.code === '23505' ? '같은 이름의 분류가 이미 있어요' : error.message);
}

function useInvalidateCategories(householdId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: keys.categories(householdId) });
    // 내역 표에 분류 이름이 같이 실려 오므로 내역도 새로 받는다.
    queryClient.invalidateQueries({ queryKey: keys.all(householdId) });
  };
}

export function useAddCategory(householdId: string) {
  const invalidate = useInvalidateCategories(householdId);
  return useMutation({
    mutationFn: async ({
      kind,
      name,
      parentId = null,
    }: {
      kind: Kind;
      name: string;
      /** 넘기면 그 대분류 아래 소분류로 만든다 */
      parentId?: string | null;
    }) => {
      // 같은 단계(대분류끼리, 또는 같은 대분류의 소분류끼리)에서 '기타'(99)보다 앞, 지금 있는 것들보다 뒤에 놓는다.
      let query = supabase
        .from('categories')
        .select('sort_order')
        .eq('household_id', householdId)
        .eq('kind', kind)
        .lt('sort_order', 99);
      query = parentId ? query.eq('parent_id', parentId) : query.is('parent_id', null);
      const { data: last, error: readError } = await query
        .order('sort_order', { ascending: false })
        .limit(1);
      if (readError) throw readError;
      const next = Math.min(((last[0]?.sort_order as number | undefined) ?? 0) + 1, 98);

      const { error } = await supabase.from('categories').insert({
        household_id: householdId,
        kind,
        name: name.trim(),
        sort_order: next,
        parent_id: parentId,
      });
      if (error) throw categoryError(error);
    },
    onSuccess: invalidate,
  });
}

export function useRenameCategory(householdId: string) {
  const invalidate = useInvalidateCategories(householdId);
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase
        .from('categories')
        .update({ name: name.trim() })
        .eq('id', id);
      if (error) throw categoryError(error);
    },
    onSuccess: invalidate,
  });
}

/** 분류를 지운다. 그 분류로 적힌 내역은 남고 분류만 비게 된다. */
export function useDeleteCategory(householdId: string) {
  const invalidate = useInvalidateCategories(householdId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('categories').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** 내역이 바뀌면 자산 금액도 DB 에서 같이 바뀌므로 자산 목록도 새로 불러온다 */
function invalidateAfterWrite(queryClient: ReturnType<typeof useQueryClient>, householdId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.all(householdId) }),
    queryClient.invalidateQueries({ queryKey: ['assets', householdId] }),
  ]);
}

export function useAddTransaction(householdId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewTransaction) => {
      const { error } = await supabase.from('transactions').insert({
        household_id: householdId,
        created_by: userId,
        kind: input.kind,
        amount: input.amount,
        occurred_on: input.occurred_on,
        occurred_time: input.occurred_time,
        asset_id: input.asset_id,
        to_asset_id: input.to_asset_id,
        category_id: input.category_id,
        merchant: input.merchant.trim() || null,
        memo: input.memo.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateAfterWrite(queryClient, householdId),
  });
}

export function useUpdateTransaction(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: NewTransaction & { id: string }) => {
      const { error } = await supabase
        .from('transactions')
        .update({
          kind: input.kind,
          amount: input.amount,
          occurred_on: input.occurred_on,
          occurred_time: input.occurred_time,
          asset_id: input.asset_id,
          to_asset_id: input.to_asset_id,
          category_id: input.category_id,
          merchant: input.merchant.trim() || null,
          memo: input.memo.trim() || null,
          // "확인 필요" 내역은 사람이 보고 저장하는 순간 장부에 들어간다.
          status: 'confirmed',
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateAfterWrite(queryClient, householdId),
  });
}

export function useDeleteTransaction(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateAfterWrite(queryClient, householdId),
  });
}
