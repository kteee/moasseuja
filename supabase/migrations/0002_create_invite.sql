-- 초대 코드는 서버에서 만든다. (앱에서 만들면 예측 가능한 난수를 쓰게 된다)
-- 아직 유효한 코드가 있으면 그걸 돌려주고, 없으면 새로 만든다.

create function public.create_invite(p_household_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_code text;
  v_exp  timestamptz;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다';
  end if;
  if not public.is_household_member(p_household_id) then
    raise exception '이 가구의 구성원이 아닙니다';
  end if;

  select i.code, i.expires_at into v_code, v_exp
  from public.household_invites i
  where i.household_id = p_household_id and i.expires_at > now()
  order by i.expires_at desc
  limit 1;

  if v_code is not null then
    return query select v_code, v_exp;
    return;
  end if;

  loop
    -- gen_random_uuid 는 암호학적 난수. 앞 8자리(16진수)만 쓴다.
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      insert into public.household_invites as i (code, household_id, created_by)
      values (v_code, p_household_id, v_uid)
      returning i.expires_at into v_exp;
      exit;
    exception when unique_violation then
      -- 코드가 겹치면 다시 뽑는다.
    end;
  end loop;

  return query select v_code, v_exp;
end;
$$;

revoke execute on function public.create_invite(uuid) from public, anon;
grant  execute on function public.create_invite(uuid) to authenticated;

-- 초대 코드는 위 함수로만 만든다.
drop policy "가구원만 초대 생성" on public.household_invites;
