-- 닉네임: 가구에 들어올 때 구글 계정 이름으로 자동 설정하고, 본인이 바꿀 수 있게 한다.

-- 구글 이름 → 없으면 이메일 앞부분. 서버 안에서만 쓰는 함수라 앱에서는 호출할 수 없게 막는다.
create function public.default_nickname(p_user_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select left(
    coalesce(
      nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
      split_part(u.email, '@', 1),
      '구성원'
    ),
    12
  )
  from auth.users u
  where u.id = p_user_id;
$$;
revoke execute on function public.default_nickname(uuid) from public, anon, authenticated;

-- 이미 들어와 있는 구성원 채우기
update public.household_members
set nickname = public.default_nickname(user_id)
where nickname is null;

-- 가구 만들기: 만든 사람의 닉네임을 같이 넣는다. (나머지는 0001 과 동일)
create or replace function public.create_household(p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다';
  end if;

  insert into public.households (name, created_by) values (p_name, v_uid) returning id into v_id;
  insert into public.household_members (household_id, user_id, role, nickname)
  values (v_id, v_uid, 'owner', public.default_nickname(v_uid));

  insert into public.categories (household_id, kind, name, sort_order) values
    (v_id, 'expense', '식비', 1), (v_id, 'expense', '생활', 2), (v_id, 'expense', '교통', 3),
    (v_id, 'expense', '주거', 4), (v_id, 'expense', '의료', 5), (v_id, 'expense', '여가', 6),
    (v_id, 'expense', '기타', 99),
    (v_id, 'income', '월급', 1), (v_id, 'income', '기타', 99);

  return v_id;
end;
$$;

-- 초대 코드로 들어가기: 들어온 사람의 닉네임을 같이 넣는다. (나머지는 0001 과 동일)
create or replace function public.join_household(p_code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다';
  end if;

  select household_id into v_id
  from public.household_invites
  where code = p_code and expires_at > now();

  if v_id is null then
    raise exception '초대 코드가 없거나 만료되었습니다';
  end if;

  insert into public.household_members (household_id, user_id, nickname)
  values (v_id, v_uid, public.default_nickname(v_uid))
  on conflict do nothing;

  return v_id;
end;
$$;

-- 내 닉네임 바꾸기. 구성원 테이블을 직접 고치게 열면 역할(owner)까지 바꿀 수 있으므로 함수로만 받는다.
create function public.set_my_nickname(p_household_id uuid, p_nickname text)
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

  update public.household_members
  set nickname = v_name
  where household_id = p_household_id and user_id = v_uid;

  if not found then
    raise exception '이 가구의 구성원이 아닙니다';
  end if;
end;
$$;
revoke execute on function public.set_my_nickname(uuid, text) from public, anon;
grant  execute on function public.set_my_nickname(uuid, text) to authenticated;
