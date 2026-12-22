-- 포트폴리오 캡처용 예시 데이터.
-- 쓰는 법: 이름이 "ㄷㅌ므ㅔㅣㄷ" 인 빈 가계부(이미 만들어 둠)에 넣는다. 이 파일 전체를 SQL Editor 에서 실행한다.
-- 넣고 나면 가계부 이름을 "우리 가계부"로 바꾼다.
-- 그 가계부에만 넣는다. 다른 가계부는 건드리지 않는다. 다 쓰고 나면 앱에서 "우리 가계부"를 삭제하면 전부 지워진다.

do $$
declare
  v_hid uuid;
  v_uid uuid;
  v_n   int;
  a_main uuid; a_save uuid; a_stock uuid; a_cash uuid; a_card uuid; a_loan uuid;
  m int;
  r record;
begin
  select count(*) into v_n from public.households where btrim(name) = 'ㄷㅌ므ㅔㅣㄷ';
  if v_n <> 1 then
    raise exception '"ㄷㅌ므ㅔㅣㄷ" 라는 이름의 가계부가 정확히 하나 있어야 해요 (지금 %개)', v_n;
  end if;
  select h.id into v_hid from public.households h where btrim(h.name) = 'ㄷㅌ므ㅔㅣㄷ';
  select m2.user_id into v_uid from public.household_members m2
  where m2.household_id = v_hid and m2.role = 'owner' limit 1;

  if exists (select 1 from public.transactions where household_id = v_hid)
     or exists (select 1 from public.assets where household_id = v_hid) then
    raise exception '"ㄷㅌ므ㅔㅣㄷ"에 이미 내역이나 자산이 있어요. 빈 가계부에서 실행해 주세요';
  end if;

  -- 자산: 9월 말에 이만큼 있었던 것으로 기록한다 (월별 추이가 보이도록)
  perform set_config('moasseuja.effective_on', '2026-09-30', true);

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

  -- 내역: 같은 틀을 10·11·12월에 넣는다. 12월은 22일까지만.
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
    loop
      insert into public.transactions
        (household_id, created_by, kind, amount, occurred_on, occurred_time,
         category_id, merchant, asset_id, to_asset_id)
      values (
        v_hid, v_uid, r.kind,
        -- 달마다 금액이 조금씩 다르게 (월급·이체·고정비는 그대로)
        case when r.kind = 'expense' and r.amount < 100000
             then (r.amount * (100 + (m - 1) * 7) / 100 / 100) * 100 else r.amount end,
        make_date(2026, 10 + m, r.d), r.tm::time,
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
    (v_hid, v_uid, 'expense', 8900,  '2026-12-22', '12:31', '편의점',   'notification', 'pending', 'example:1'),
    (v_hid, v_uid, 'expense', 31500, '2026-12-22', '19:02', '온라인 서점', 'notification', 'pending', 'example:2');

  -- 예산: 전체 250만 원, 식비 60만 원, 여가 20만 원 (10월부터)
  insert into public.budgets (household_id, category_id, effective_from, amount, created_by)
  values (v_hid, null, '2026-10-01', 2500000, v_uid);
  insert into public.budgets (household_id, category_id, effective_from, amount, created_by)
  select v_hid, c.id, '2026-10-01', b.amount, v_uid
  from (values ('식비', 600000), ('여가', 200000)) as b (name, amount)
  join public.categories c
    on c.household_id = v_hid and c.kind = 'expense' and c.parent_id is null and c.name = b.name;

  update public.households set name = '우리 가계부' where id = v_hid;
end $$;
