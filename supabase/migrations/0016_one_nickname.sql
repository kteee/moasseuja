-- 0016: 닉네임을 가계부마다 따로 두지 않고 한 사람당 하나로 통일한다.

-- 이미 가계부마다 다른 닉네임이 있으면, 가장 먼저 들어간 가계부의 닉네임으로 맞춘다.
update public.household_members m
set nickname = first.nickname
from (
  select distinct on (user_id) user_id, nickname
  from public.household_members
  where nickname is not null
  order by user_id, joined_at
) first
where m.user_id = first.user_id and m.nickname is distinct from first.nickname;

-- 닉네임 바꾸기: 내가 들어간 모든 가계부에 같이 적용 (앱에서 부르는 모양은 그대로)
create or replace function public.set_my_nickname(p_household_id uuid, p_nickname text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_name text := trim(p_nickname);
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 12 then
    raise exception '닉네임은 1~12자로 입력해주세요';
  end if;
  if not exists (
    select 1 from public.household_members
    where household_id = p_household_id and user_id = v_uid
  ) then
    raise exception '이 가구의 구성원이 아닙니다';
  end if;

  update public.household_members set nickname = v_name where user_id = v_uid;
end;
$$;

-- 새 가계부를 만들거나 들어갈 때: 이미 쓰던 닉네임이 있으면 그걸로
create or replace function public.reuse_my_nickname()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
begin
  select nickname into v_name from public.household_members
  where user_id = new.user_id and nickname is not null
  order by joined_at
  limit 1;
  if v_name is not null then
    new.nickname := v_name;
  end if;
  return new;
end;
$$;

drop trigger if exists household_members_reuse_nickname on public.household_members;
create trigger household_members_reuse_nickname
  before insert on public.household_members
  for each row execute function public.reuse_my_nickname();
