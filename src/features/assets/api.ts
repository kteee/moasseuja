import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** 자산 종류 (예금·적금·카드·대출 …). 가계부마다 직접 추가·이름 바꾸기·삭제한다. */
export type AssetGroup = {
  id: string;
  name: string;
  /** 부채면 갚을 돈을 적고 합계에서 뺀다 */
  debt: boolean;
  /** 그림 열쇠 (asset-icon.tsx 의 ASSET_ICONS) */
  icon: string;
  sort_order: number;
};

export type Asset = {
  id: string;
  group_id: string;
  /** 종류를 따라 DB 가 맞춰 준다 */
  debt: boolean;
  name: string;
  /** 원 단위 정수. 카드·대출은 갚을 돈을 양수로 적는다. 내역에 따라 마이너스가 될 수도 있다. */
  amount: number;
  memo: string | null;
  /** 개인 자산이면 그 구성원, 비어 있으면 공통 */
  owner_id: string | null;
};

export type AssetInput = Omit<Asset, 'id' | 'memo' | 'debt'> & { id?: string; memo: string };

/** 한 달의 말일 기준 합계 (DB 의 net_worth_history 가 내역 날짜 기준으로 계산한다) */
export type MonthTotal = {
  /** 그 달의 1일 "YYYY-MM-01" */
  month: string;
  assets: number;
  debts: number;
  /** 그 달 말일까지 기록이 있었는지. 자산을 처음 적기 전 달은 false */
  known: boolean;
};

const keys = {
  all: (householdId: string) => ['assets', householdId] as const,
  list: (householdId: string) => ['assets', householdId, 'list'] as const,
  groups: (householdId: string) => ['assets', householdId, 'groups'] as const,
  history: (householdId: string, months: number) =>
    ['assets', householdId, 'history', months] as const,
};

/**
 * 한 자산의 금액 변동 기록 (날짜 "YYYY-MM-DD" 와 바뀐 금액). before 날짜 전까지만, 오래된 순.
 * 어느 날 끝의 잔액 = 그날까지의 변동을 다 더한 값. 내역은 내역 날짜, 직접 고친 금액은 고친 날로 잡힌다.
 */
export function useAssetMovements(householdId: string, assetId: string, before: string) {
  return useQuery({
    queryKey: ['assets', householdId, 'movements', assetId, before] as const,
    queryFn: async (): Promise<{ on: string; amount: number }[]> => {
      const { data, error } = await supabase
        .from('asset_movements')
        .select('effective_on, amount')
        .eq('household_id', householdId)
        .eq('asset_id', assetId)
        .lt('effective_on', before)
        .order('effective_on', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((m) => ({ on: m.effective_on as string, amount: Number(m.amount) }));
    },
  });
}

export function useAssets(householdId: string) {
  return useQuery({
    queryKey: keys.list(householdId),
    queryFn: async (): Promise<Asset[]> => {
      const { data, error } = await supabase
        .from('assets')
        .select('id, group_id, debt, name, amount, memo, owner_id')
        .eq('household_id', householdId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data as Asset[];
    },
  });
}

/** 최근 months 달의 말일 기준 합계. 이번 달이 맨 앞에 온다. */
export function useNetWorthHistory(householdId: string, months: number) {
  return useQuery({
    queryKey: keys.history(householdId, months),
    queryFn: async (): Promise<MonthTotal[]> => {
      const { data, error } = await supabase.rpc('net_worth_history', {
        p_household_id: householdId,
        p_months: months,
      });
      if (error) throw error;
      return (data as MonthTotal[]).map((r) => ({
        ...r,
        assets: Number(r.assets),
        debts: Number(r.debts),
      }));
    },
  });
}

/** id 가 있으면 고치고, 없으면 새로 넣는다. */
export function useSaveAsset(householdId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: AssetInput) => {
      const values = {
        group_id: input.group_id,
        name: input.name.trim(),
        amount: input.amount,
        memo: input.memo.trim() || null,
        owner_id: input.owner_id,
      };
      const { error } = id
        ? await supabase.from('assets').update(values).eq('id', id)
        : await supabase
            .from('assets')
            .insert({ ...values, household_id: householdId, created_by: userId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(householdId) }),
  });
}

export function useDeleteAsset(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('assets').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(householdId) }),
  });
}

/** 자산 종류 목록 (정한 순서대로) */
export function useAssetGroups(householdId: string) {
  return useQuery({
    queryKey: keys.groups(householdId),
    queryFn: async (): Promise<AssetGroup[]> => {
      const { data, error } = await supabase
        .from('asset_groups')
        .select('id, name, debt, icon, sort_order')
        .eq('household_id', householdId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data as AssetGroup[];
    },
  });
}

export type AssetGroupInput = Omit<AssetGroup, 'id' | 'sort_order'> & { id?: string };

/** id 가 있으면 고치고, 없으면 맨 뒤에 새로 넣는다. */
export function useSaveAssetGroup(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: AssetGroupInput & { nextOrder?: number }) => {
      const values = { name: input.name.trim(), debt: input.debt, icon: input.icon };
      const { error } = id
        ? await supabase.from('asset_groups').update(values).eq('id', id)
        : await supabase.from('asset_groups').insert({
            ...values,
            household_id: householdId,
            sort_order: input.nextOrder ?? 0,
          });
      if (error) {
        if (error.code === '23505') throw new Error('같은 이름의 그룹이 이미 있어요');
        throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(householdId) }),
  });
}

/**
 * 그룹 순서를 통째로 다시 매긴다: ids 순서대로 sort_order = 0, 1, 2 …
 * 화면이 바로 바뀌도록 캐시 먼저 바꾸고, 실패하면 다시 불러온다.
 */
export function useReorderAssetGroups(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const before = queryClient.getQueryData<AssetGroup[]>(keys.groups(householdId)) ?? [];
      const old = new Map(before.map((g) => [g.id, g.sort_order]));
      const changed = ids.map((id, i) => ({ id, i })).filter(({ id, i }) => old.get(id) !== i);
      const results = await Promise.all(
        changed.map(({ id, i }) =>
          supabase.from('asset_groups').update({ sort_order: i }).eq('id', id),
        ),
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: keys.groups(householdId) });
      const before = queryClient.getQueryData<AssetGroup[]>(keys.groups(householdId));
      if (before) {
        const byId = new Map(before.map((g) => [g.id, g]));
        queryClient.setQueryData<AssetGroup[]>(
          keys.groups(householdId),
          ids.flatMap((id, i) => {
            const g = byId.get(id);
            return g ? [{ ...g, sort_order: i }] : [];
          }),
        );
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.all(householdId) }),
  });
}

/** 자산이 들어 있는 종류는 지울 수 없다. */
export function useDeleteAssetGroup(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('asset_groups').delete().eq('id', id);
      if (error) {
        if (error.code === '23503') throw new Error('이 그룹에 자산이 있어서 지울 수 없어요');
        throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(householdId) }),
  });
}
