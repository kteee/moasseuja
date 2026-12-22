-- 0018: 테스트 계정(아이디·비밀번호 로그인, 이메일이 @moja.test)은 회원 탈퇴를 막는다.
-- 포트폴리오에 적어 둔 계정이라 여러 사람이 같이 쓴다. 나머지는 0014 와 동일.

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

  if exists (
    select 1 from auth.users u
    where u.id = v_uid and lower(u.email) like '%@moja.test'
  ) then
    raise exception '테스트 계정은 탈퇴할 수 없습니다';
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
