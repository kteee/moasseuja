-- 실시간 공유: 가구의 데이터가 바뀌면 그 가구 채널(household:<id>)로 "바뀌었다"는 신호만 보낸다.
-- 내용은 싣지 않는다. 신호를 받은 앱이 평소 쓰던 조회(RLS 적용)를 다시 해서 화면을 갱신한다.

create function public.notify_household_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_hid uuid;
begin
  if tg_op = 'DELETE' then
    v_hid := old.household_id;
  else
    v_hid := new.household_id;
  end if;

  perform realtime.send(
    jsonb_build_object('table', tg_table_name, 'op', tg_op),  -- payload
    'changed',                                                 -- event
    'household:' || v_hid::text,                               -- topic
    true                                                       -- private (정책 통과한 사람만 수신)
  );
  return null;
end;
$$;

create trigger transactions_notify_change
  after insert or update or delete on public.transactions
  for each row execute function public.notify_household_change();

create trigger categories_notify_change
  after insert or update or delete on public.categories
  for each row execute function public.notify_household_change();

create trigger household_members_notify_change
  after insert or update or delete on public.household_members
  for each row execute function public.notify_household_change();

-- 가구원만 자기 가구 채널을 들을 수 있다.
create policy "가구원만 가구 채널 수신" on realtime.messages
  for select to authenticated
  using (
    realtime.topic() like 'household:%'
    and public.is_household_member(
      nullif(split_part(realtime.topic(), ':', 2), '')::uuid
    )
  );
