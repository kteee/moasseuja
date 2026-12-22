-- 0015: 관리자가 멤버를 내보낸다. 내보낸 멤버가 적은 내역은 가계부에 남는다 ("나간 멤버").
create or replace function public.remove_household_member(p_household_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.household_members
    where household_id = p_household_id and user_id = auth.uid() and role = 'owner'
  ) then
    raise exception '관리자만 멤버를 내보낼 수 있어요';
  end if;
  if p_user_id = auth.uid() then
    raise exception '나 자신은 내보낼 수 없어요';
  end if;

  delete from public.household_members
  where household_id = p_household_id and user_id = p_user_id;
end;
$$;

revoke all on function public.remove_household_member(uuid, uuid) from public;
grant execute on function public.remove_household_member(uuid, uuid) to authenticated;
