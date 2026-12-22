-- 0014: 회원 탈퇴.
--  · 나 혼자 쓰는 가계부는 통째로 지운다.
--  · 같이 쓰는 가계부에서 내가 관리자면 가장 먼저 들어온 다른 멤버에게 관리자를 넘긴다.
--  · 같이 쓰는 가계부에 내가 적은 내역·자산은 남기고, 적은 사람만 비운다 (앱에서 "나간 멤버").
--  · 마지막으로 로그인 계정을 지운다.

-- 적은 사람이 지워져도 기록은 남도록: not null 을 풀고, 계정이 지워지면 비운다.
alter table public.households alter column created_by drop not null;
alter table public.household_invites alter column created_by drop not null;
alter table public.transactions alter column created_by drop not null;
alter table public.assets alter column created_by drop not null;

alter table public.households drop constraint if exists households_created_by_fkey;
alter table public.households add constraint households_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;
alter table public.household_invites drop constraint if exists household_invites_created_by_fkey;
alter table public.household_invites add constraint household_invites_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;
alter table public.transactions drop constraint if exists transactions_created_by_fkey;
alter table public.transactions add constraint transactions_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;
alter table public.assets drop constraint if exists assets_created_by_fkey;
alter table public.assets add constraint assets_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_household uuid;
  v_next uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요해요';
  end if;

  for v_household in
    select household_id from public.household_members where user_id = v_uid
  loop
    if not exists (
      select 1 from public.household_members
      where household_id = v_household and user_id <> v_uid
    ) then
      -- 나 혼자 쓰는 가계부: 내역·자산 먼저 지우고 (자산 기록 트리거가 가계부가 있을 때 돌게) 가계부 삭제
      delete from public.transactions where household_id = v_household;
      delete from public.assets where household_id = v_household;
      delete from public.households where id = v_household;
    elsif exists (
      select 1 from public.household_members
      where household_id = v_household and user_id = v_uid and role = 'owner'
    ) then
      -- 같이 쓰는 가계부의 관리자: 가장 먼저 들어온 다른 멤버에게 넘긴다
      select user_id into v_next from public.household_members
      where household_id = v_household and user_id <> v_uid
      order by joined_at
      limit 1;
      update public.household_members set role = 'owner'
      where household_id = v_household and user_id = v_next;
    end if;
  end loop;

  -- 계정 삭제: 남은 멤버 줄은 같이 지워지고, 적은 기록의 적은 사람은 비워진다
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
