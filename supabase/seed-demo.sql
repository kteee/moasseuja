-- 테스트 계정(test@moja.test)용 예시 가계부 "체험 가계부"를 만든다.
-- 쓰는 법: 이 파일 전체를 Supabase SQL Editor 에서 실행한다.
-- 다시 실행하면 테스트 계정의 "체험 가계부"를 지우고 처음 상태로 새로 만든다 (방문자가 내역을 바꿔 놓았을 때).
-- 테스트 계정이 관리자인 "체험 가계부"만 건드린다. 다른 계정과 가계부는 바꾸지 않는다.

do $$
declare
  v_uid   uuid;
  v_hid   uuid;
  v_old   uuid;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_start date := (date_trunc('month', (now() at time zone 'Asia/Seoul')::date) - interval '2 months')::date;
  a_main uuid; a_save uuid; a_stock uuid; a_cash uuid; a_card uuid; a_loan uuid;
  m int;
  r record;
begin
  select id into v_uid from auth.users where lower(email) = 'test@moja.test';
  if v_uid is null then
    raise exception 'test@moja.test 계정이 없습니다';
  end if;

  -- 예전에 만든 체험 가계부 지우기 (내역·자산 먼저)
  for v_old in
    select h.id from public.households h
    join public.household_members hm on hm.household_id = h.id
    where hm.user_id = v_uid and hm.role = 'owner' and h.name = '체험 가계부'
  loop
    delete from public.transactions where household_id = v_old;
    delete from public.assets where household_id = v_old;
    delete from public.households where id = v_old;
  end loop;

  -- 앱과 같은 함수로 만들어 기본 분류·자산 종류까지 채운다
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  v_hid := public.create_household('체험 가계부');
  update public.household_members set nickname = '홍길동' where user_id = v_uid;

  -- 자산: 두 달 전이 시작되기 직전에 이만큼 있었던 것으로 기록한다 (월별 추이가 보이도록)
  perform set_config('moasseuja.effective_on', (v_start - 1)::text, true);

  insert into public.assets (household_id, group_id, name, amount, created_by)
  select v_hid, g.id, '생활비 통장', 2400000, v_uid from public.asset_groups g
  where g.household_id = v_hid and g.icon = 'deposit' returning id into a_main;
  insert into public.assets (household_id, group_id, name, amount, created_by)
  select v_hid, g.id, '청약 적금', 8500000, v_uid from public.asset_groups g
  where g.household_id = v_hid and g.icon = 'savings' returning id into a_save;
  insert into public.assets (household_id, group_id, name, amount, created_by)
  select v_hid, g.id, '주식 계좌', 5200000, v_uid from public.asset_groups g
  where g.household_id = v_hid and g.icon = 'stock' returning id into a_stock;
  insert into public.assets (household_id, group_id, name, amount, created_by)
  select v_hid, g.id, '비상금', 300000, v_uid from public.asset_groups g
  where g.household_id = v_hid and g.icon = 'cash' returning id into a_cash;
  insert into public.assets (household_id, group_id, name, amount, created_by)
  select v_hid, g.id, '생활비 카드', 0, v_uid from public.asset_groups g
  where g.household_id = v_hid and g.icon = 'card' returning id into a_card;
  insert into public.assets (household_id, group_id, name, amount, created_by)
  select v_hid, g.id, '전세 대출', 42000000, v_uid from public.asset_groups g
  where g.household_id = v_hid and g.icon = 'loan' returning id into a_loan;

  perform set_config('moasseuja.effective_on', '', true);

  -- 내역: 같은 틀을 지지난달·지난달·이번 달에 넣는다. 이번 달은 오늘까지만.
  for m in 0..2 loop
    for r in
      select * from (values
        -- (일, 시각, 구분, 금액, 대분류, 소분류, 내용, 자산, 받는 자산)
        ( 1, '09:00', 'income',   3200000, '월급', null,          '월급',            'main', null),
        ( 1, '09:30', 'expense',   650000, '주거', '월세·관리비', '관리비·월세',      'main', null),
        ( 1, '10:00', 'transfer',  500000, null,   null,          '적금 이체',        'main', 'save'),
        ( 2, '12:20', 'expense',    11000, '식비', '외식',        '김밥천국',         'card', null),
        ( 3, '19:40', 'expense',    48200, '식비', '장보기',      '동네 마트',        'card', null),
        ( 4, '08:10', 'expense',    55000, '교통', '대중교통',    '교통카드 충전',    'card', null),
        ( 5, '13:05', 'expense',     5500, '식비', '카페·간식',   '아메리카노',       'card', null),
        ( 6, '20:15', 'expense',    23900, '식비', '배달',        '치킨',             'card', null),
        ( 7, '15:30', 'expense',    32000, '여가', '문화·여행',   '영화 예매',        'card', null),
        ( 8, '11:00', 'expense',    17000, '생활', '구독',        '영상 구독',        'card', null),
        ( 9, '18:50', 'expense',    62300, '식비', '장보기',      '대형 마트',        'card', null),
        (10, '10:00', 'expense',    89000, '생활', '통신비',      '휴대폰 요금',      'main', null),
        (11, '12:40', 'expense',    13500, '식비', '외식',        '칼국수',           'card', null),
        (12, '09:15', 'expense',    24800, '생활', '생필품',      '세제·휴지',        'card', null),
        (13, '14:00', 'expense',    18000, '의료', '병원',        '내과',             'card', null),
        (13, '14:20', 'expense',     6200, '의료', '약국',        '약국',             'card', null),
        (14, '19:30', 'expense',    74000, '식비', '외식',        '기념일 저녁',      'card', null),
        (15, '10:00', 'transfer',  400000, null,   null,          '카드 대금',        'main', 'card'),
        (15, '10:30', 'income',    150000, '기타', null,          '중고 거래',        'main', null),
        (16, '08:30', 'expense',    60000, '교통', '주유·주차',   '주유',             'card', null),
        (17, '13:10', 'expense',     4800, '식비', '카페·간식',   '카페라테',         'card', null),
        (18, '20:00', 'expense',    59000, '여가', '쇼핑',        '겨울 니트',        'card', null),
        (19, '07:00', 'expense',    50000, '여가', '운동',        '헬스장',           'main', null),
        (20, '18:20', 'expense',    38700, '식비', '장보기',      '동네 마트',        'card', null),
        (21, '12:00', 'expense',    27000, '식비', '배달',        '피자',             'card', null),
        (22, '09:40', 'expense',    42000, '주거', '공과금',      '도시가스',         'main', null),
        (22, '21:10', 'expense',    15000, '기타', null,          '경조사 화환 분담', 'cash', null)
      ) as t (d, tm, kind, amount, cat, sub, title, src, dst)
      where (v_start + make_interval(months => m))::date + t.d - 1 <= v_today
    loop
      insert into public.transactions
        (household_id, created_by, kind, amount, occurred_on, occurred_time,
         category_id, merchant, asset_id, to_asset_id)
      values (
        v_hid, v_uid, r.kind,
        -- 달마다 금액이 조금씩 다르게 (월급·이체·고정비는 그대로)
        case when r.kind = 'expense' and r.amount < 100000
             then (r.amount * (100 + (m - 1) * 7) / 100 / 100) * 100 else r.amount end,
        (v_start + make_interval(months => m))::date + r.d - 1, r.tm::time,
        (select coalesce(s.id, p.id)
           from public.categories p
           left join public.categories s
             on s.parent_id = p.id and s.name = r.sub
          where p.household_id = v_hid and p.parent_id is null
            and p.name = r.cat
            and p.kind = case when r.kind = 'income' then 'income' else 'expense' end),
        r.title,
        case r.src when 'main' then a_main when 'card' then a_card when 'cash' then a_cash end,
        case r.dst when 'save' then a_save when 'card' then a_card end
      );
    end loop;
  end loop;

  -- 결제 알림으로 들어와 확인을 기다리는 내역 (자산·분류 없음, 잔액에 반영 안 됨)
  insert into public.transactions
    (household_id, created_by, kind, amount, occurred_on, occurred_time, merchant, source, status, source_key)
  values
    (v_hid, v_uid, 'expense', 8900,  v_today, '12:31', '편의점',   'notification', 'pending', 'example:1'),
    (v_hid, v_uid, 'expense', 31500, v_today, '19:02', '온라인 서점', 'notification', 'pending', 'example:2');

  -- 예산: 전체 250만 원, 식비 60만 원, 여가 20만 원 (지지난달부터)
  insert into public.budgets (household_id, category_id, effective_from, amount, created_by)
  values (v_hid, null, v_start, 2500000, v_uid);
  insert into public.budgets (household_id, category_id, effective_from, amount, created_by)
  select v_hid, c.id, v_start, b.amount, v_uid
  from (values ('식비', 600000), ('여가', 200000)) as b (name, amount)
  join public.categories c
    on c.household_id = v_hid and c.kind = 'expense' and c.parent_id is null and c.name = b.name;

end $$;
