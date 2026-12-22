import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type Household = { id: string; name: string; role: 'owner' | 'member' };
export type Member = { user_id: string; role: 'owner' | 'member'; nickname: string | null };
export type Invite = { code: string; expires_at: string };

const keys = {
  mine: (userId: string) => ['household', 'mine', userId] as const,
  selected: (userId: string) => ['household', 'selected', userId] as const,
  members: (householdId: string) => ['household', householdId, 'members'] as const,
  invite: (householdId: string) => ['household', householdId, 'invite'] as const,
};

/** 내가 속한 가계부 전부. 먼저 들어간 것이 앞에 온다. */
export function useMyHouseholds(userId: string | undefined) {
  return useQuery({
    queryKey: keys.mine(userId ?? 'signed-out'),
    enabled: Boolean(userId),
    queryFn: async (): Promise<Household[]> => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from('household_members')
        .select('role, households ( id, name )')
        .eq('user_id', userId)
        .order('joined_at', { ascending: true });
      if (error) throw error;

      // DB 타입을 아직 생성하지 않아 배열로 추론되지만, 실제로는 가구 하나(객체)가 온다.
      type Row = { role: Household['role']; households: { id: string; name: string } | null };
      return (data as unknown as Row[])
        .filter((row) => row.households)
        .map((row) => ({ id: row.households!.id, name: row.households!.name, role: row.role }));
    },
  });
}

/** 이 폰에서 마지막으로 고른 가계부 id. 고른 적이 없으면 null. */
export function useSelectedHouseholdId(userId: string | undefined) {
  return useQuery({
    queryKey: keys.selected(userId ?? 'signed-out'),
    enabled: Boolean(userId),
    staleTime: Infinity,
    queryFn: async () => (await AsyncStorage.getItem(selectedKey(userId!))) ?? null,
  });
}

/** 가계부를 바꾼다. 고른 것은 이 폰에 기억해 두고 다음에 켤 때도 그 가계부로 연다. */
export function useSelectHousehold(userId: string) {
  const queryClient = useQueryClient();
  return async (householdId: string) => {
    queryClient.setQueryData(keys.selected(userId), householdId);
    await AsyncStorage.setItem(selectedKey(userId), householdId);
  };
}

function selectedKey(userId: string) {
  return `selected_household:${userId}`;
}

export function useMembers(householdId: string) {
  return useQuery({
    queryKey: keys.members(householdId),
    queryFn: async (): Promise<Member[]> => {
      const { data, error } = await supabase
        .from('household_members')
        .select('user_id, role, nickname')
        .eq('household_id', householdId)
        .order('joined_at', { ascending: true });
      if (error) throw error;
      return data as Member[];
    },
  });
}

/** 아직 유효한 초대 코드. 없으면 null. */
export function useInvite(householdId: string) {
  return useQuery({
    queryKey: keys.invite(householdId),
    queryFn: async (): Promise<Invite | null> => {
      const { data, error } = await supabase
        .from('household_invites')
        .select('code, expires_at')
        .eq('household_id', householdId)
        .gt('expires_at', new Date().toISOString())
        .order('expires_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data[0] as Invite | undefined) ?? null;
    },
  });
}

export function useCreateHousehold(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    /** 새 가계부 id 를 돌려준다 */
    mutationFn: async (name: string) => {
      const { data, error } = await supabase.rpc('create_household', { p_name: name.trim() });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.mine(userId) }),
  });
}

export function useJoinHousehold(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const { error } = await supabase.rpc('join_household', {
        p_code: code.trim().toUpperCase(),
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.mine(userId) }),
  });
}

/** 가계부 이름 바꾸기 (만든 사람만) */
export function useRenameHousehold(userId: string, householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase
        .from('households')
        .update({ name: name.trim() })
        .eq('id', householdId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.mine(userId) }),
  });
}

/** 가계부 삭제 (만든 사람만). 내역·자산·분류가 모두 지워진다. */
export function useDeleteHousehold(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (householdId: string) => {
      const { error } = await supabase.rpc('delete_household', { p_household_id: householdId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.mine(userId) }),
  });
}

/** 가계부 탈퇴 (참여한 사람만). 내가 적은 내역은 가계부에 남는다. */
export function useLeaveHousehold(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (householdId: string) => {
      const { error } = await supabase
        .from('household_members')
        .delete()
        .eq('household_id', householdId)
        .eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.mine(userId) }),
  });
}

/** 관리자가 멤버를 내보낸다. 그 멤버가 적은 내역은 남는다. */
export function useRemoveMember(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.rpc('remove_household_member', {
        p_household_id: householdId,
        p_user_id: memberId,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.members(householdId) }),
  });
}

export function useSetNickname(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (nickname: string) => {
      const { error } = await supabase.rpc('set_my_nickname', {
        p_household_id: householdId,
        p_nickname: nickname.trim(),
      });
      if (error) throw error;
    },
    // 닉네임은 모든 가계부에 같이 바뀌므로 가계부 쪽 캐시를 통째로 새로 받는다
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['household'] }),
  });
}

/** 구성원 표시 이름. 닉네임이 아직 없으면 "구성원 N". */
export function memberName(members: Member[] | undefined, userId: string) {
  const index = members?.findIndex((m) => m.user_id === userId) ?? -1;
  if (!members) return '';
  // 가계부를 나갔거나 탈퇴한 사람이 적은 기록
  if (index < 0) return '나간 멤버';
  return members[index].nickname ?? `구성원 ${index + 1}`;
}

export function useCreateInvite(householdId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('create_invite', { p_household_id: householdId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.invite(householdId) }),
  });
}
