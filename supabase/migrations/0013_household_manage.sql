-- 0013: 내가 만든 가계부 관리 (이름 바꾸기·삭제). 참여한 가계부는 보기만.

-- 가계부 이름은 만든 사람만 바꿀 수 있다 (전에는 가구원 누구나).
drop policy if exists "가구원만 가구 이름 수정" on public.households;
create policy "만든 사람만 가구 이름 수정" on public.households
  for update to authenticated
  using (exists (
    select 1 from public.household_members m
    where m.household_id = households.id and m.user_id = (select auth.uid()) and m.role = 'owner'
  ))
  with check (exists (
    select 1 from public.household_members m
    where m.household_id = households.id and m.user_id = (select auth.uid()) and m.role = 'owner'
  ));

-- 가계부 삭제: 만든 사람만. 내역·자산을 먼저 지워 자산 기록 트리거가 가계부가 있을 때 돌게 하고,
-- 나머지(분류·자산 그룹·구성원·초대·기록)는 가계부를 지우면 같이 지워진다.
create or replace function public.delete_household(p_household_id uuid)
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
    raise exception '가계부를 만든 사람만 지울 수 있어요';
  end if;

  delete from public.transactions where household_id = p_household_id;
  delete from public.assets where household_id = p_household_id;
  delete from public.households where id = p_household_id;
end;
$$;

revoke all on function public.delete_household(uuid) from public;
grant execute on function public.delete_household(uuid) to authenticated;
