-- 資料表約束與 Postgres function 的測試。全部在一個交易內，結束時回滾。
begin;

create function pg_temp.expect_error(p_sql text, p_expected text)
returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected error % but statement succeeded: %', p_expected, p_sql;
exception
  when others then
    if sqlerrm like 'expected error %' then raise; end if;
    -- p_expected 可用 | 分隔多個可接受的值
    if not (sqlerrm = any(string_to_array(p_expected, '|')) or sqlstate = any(string_to_array(p_expected, '|'))) then
      raise exception 'expected % but got % (%) for: %', p_expected, sqlerrm, sqlstate, p_sql;
    end if;
end;
$$;

create function pg_temp.assert(p_ok boolean, p_msg text)
returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'assertion failed: %', p_msg; end if;
end;
$$;

-- 測試資料：成員 1、2、3、4
insert into member (line_user_id, display_name)
select 'U' || i, 'm' || i from generate_series(1, 4) i;

insert into category (name) values ('旅遊'), ('聚餐');
update category set is_delete = true where name = '聚餐';

do $$
declare
  m1 bigint := (select member_id from member where line_user_id = 'U1');
  m2 bigint := (select member_id from member where line_user_id = 'U2');
  m3 bigint := (select member_id from member where line_user_id = 'U3');
  m4 bigint := (select member_id from member where line_user_id = 'U4');
  c_trip bigint := (select category_id from category where name = '旅遊');
  c_del  bigint := (select category_id from category where name = '聚餐');
  e bigint;
  b bigint;
  b2 bigint;
begin
  -- ---- 建立活動 ----
  perform pg_temp.expect_error(format(
    $q$select create_event(%s, 'x', 'ABCDEFGH', p_category_ids => array[%s]::bigint[])$q$, m1, c_del),
    'VALIDATION_ERROR');
  perform pg_temp.expect_error(format(
    $q$select create_event(%s, '   ', 'ABCDEFGH')$q$, m1), '23514');
  perform pg_temp.expect_error(format(
    $q$select create_event(%s, 'x', 'abc')$q$, m1), '23514');
  perform pg_temp.expect_error(format(
    $q$select create_event(%s, 'x', 'ABCDEFGH', null, '2026-12-20', '2026-12-19')$q$, m1), '23514');
  perform pg_temp.expect_error(format(
    $q$select create_event(%s, 'x', 'ABCDEFGH', null, '2026-12-20', '2026-12-20', '10:00', '09:00')$q$, m1), '23514');
  perform pg_temp.expect_error(format(
    $q$select create_event(%s, 'x', 'ABCDEFGH', null, null, null, '10:00')$q$, m1), '23514');

  e := create_event(m1, '  墾丁三天兩夜 ', 'INVITE01', null, '2026-12-20', '2026-12-22',
                    p_category_ids => array[c_trip, c_trip]);
  perform pg_temp.assert((select title from event where event_id = e) = '墾丁三天兩夜', 'title trimmed');
  perform pg_temp.assert((select is_published from event where event_id = e) = false, 'new event unpublished');
  perform pg_temp.assert((select currency from event where event_id = e) = 'TWD', 'default currency TWD');
  perform pg_temp.expect_error(format(
    $q$select create_event(%s, 'x', 'ABCDEFGH', p_currency => 'twd')$q$, m1), '23514');
  perform pg_temp.assert((select is_host from event_member where event_id = e and member_id = m1), 'creator is host');
  perform pg_temp.assert((select count(*) from category_event where event_id = e) = 1, 'category deduped');

  -- ---- 未發布：不能加入、不能記帳 ----
  perform pg_temp.expect_error(format($q$select join_event(%s, 'INVITE01')$q$, m2), 'EVENT_NOT_PUBLISHED');
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, true, '[{"member_id":%s}]')$q$, m1, e, m1, m1),
    'EVENT_NOT_PUBLISHED');

  -- ---- 修改與發布 ----
  perform update_event(e, '{"content":"說明","is_published":true}', array[]::bigint[]);
  perform pg_temp.assert((select is_published and content = '說明' and title = '墾丁三天兩夜'
                          from event where event_id = e), 'patch only given fields');
  perform pg_temp.assert((select count(*) from category_event where event_id = e) = 0, 'categories replaced');
  perform pg_temp.expect_error(format($q$select update_event(%s, '{"is_published":false}')$q$, e),
                               'EVENT_ALREADY_PUBLISHED');
  perform pg_temp.expect_error($q$select update_event(-1, '{"title":"x"}')$q$, 'NOT_FOUND');

  -- ---- 加入 ----
  perform pg_temp.expect_error(format($q$select join_event(%s, 'NOPE0000')$q$, m2), 'NOT_FOUND');
  perform pg_temp.assert(join_event(m2, ' invite01 ') = e, 'join by code (case-insensitive)');
  perform join_event(m2, 'INVITE01');
  perform join_event(m3, 'INVITE01');
  perform pg_temp.assert((select count(*) from event_member where event_id = e) = 3, 'no duplicate join');

  -- ---- 帳單：均分 ----
  b := save_bill(m2, e, null, '午餐', m1, 1000, true,
                 format('[{"member_id":%s},{"member_id":%s},{"member_id":%s,"charge":5}]', m1, m2, m3)::jsonb);
  perform pg_temp.assert((select created_by = m2 and is_equal from bill where bill_id = b),
                         'bill defaults');
  perform pg_temp.assert((select count(*) = 3 and bool_and(charge is null) from bill_member where bill_id = b),
                         'equal split stores null charge');

  -- ---- 帳單：錯誤情況 ----
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, true, '[{"member_id":%s}]')$q$, m4, e, m1, m1),
    'NOT_FOUND');                                    -- 非成員
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, true, '[{"member_id":%s}]')$q$, m1, e, m4, m1),
    'NOT_EVENT_MEMBER');                             -- 付款人非成員
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, true, '[{"member_id":%s}]')$q$, m1, e, m1, m4),
    'NOT_EVENT_MEMBER');                             -- 分攤者非成員
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, true, '[]')$q$, m1, e, m1),
    'VALIDATION_ERROR');                             -- 沒有分攤者
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, true, '[{"member_id":%s},{"member_id":%s}]')$q$,
    m1, e, m1, m1, m1), 'VALIDATION_ERROR');         -- 重複分攤者
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, false, '[{"member_id":%s,"charge":60},{"member_id":%s,"charge":30}]')$q$,
    m1, e, m1, m1, m2), 'SHARES_MISMATCH');
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, false, '[{"member_id":%s,"charge":100},{"member_id":%s}]')$q$,
    m1, e, m1, m1, m2), 'VALIDATION_ERROR');         -- 自訂但缺金額
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 0, true, '[{"member_id":%s}]')$q$, m1, e, m1, m1),
    '23514');                                        -- 金額需大於 0
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, %s, null, 'x', %s, 100, false, '[{"member_id":%s,"charge":110},{"member_id":%s,"charge":-10}]')$q$,
    m1, e, m1, m1, m2), '23514');                    -- 金額不可為負

  -- ---- 帳單：自訂金額與更新 ----
  b2 := save_bill(m3, e, null, '車資', m2, 300, false,
                  format('[{"member_id":%s,"charge":100},{"member_id":%s,"charge":200}]', m2, m3)::jsonb);
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, null, %s, 'y', %s, 300, true, '[{"member_id":%s}]')$q$, m1, b2, m1, m1),
    'FORBIDDEN');                                    -- 主揪也不能改別人的帳單
  perform save_bill(m3, null, b2, '車資（改）', m3, 300, true,
                    format('[{"member_id":%s},{"member_id":%s}]', m2, m3)::jsonb);
  perform pg_temp.assert((select title = '車資（改）' and created_by = m3 and payer_id = m3
                          from bill where bill_id = b2), 'bill updated, creator kept');
  perform pg_temp.assert((select count(*) = 2 and bool_and(charge is null) from bill_member where bill_id = b2),
                         'shares replaced');
  perform pg_temp.expect_error(format(
    $q$select save_bill(%s, null, -1, 'y', %s, 1, true, '[{"member_id":%s}]')$q$, m1, m1, m1), 'NOT_FOUND');

  -- ---- 幣別：有帳單後不可更改 ----
  perform pg_temp.expect_error(format($q$select update_event(%s, '{"currency":"JPY"}')$q$, e), 'EVENT_HAS_BILLS');
  perform update_event(e, '{"currency":"TWD","title":"墾丁"}');   -- 幣別沒變，其他欄位可改

  -- ---- 主揪與成員 ----
  perform pg_temp.expect_error(format($q$select set_event_host(%s, %s, false)$q$, e, m1), 'LAST_HOST');
  perform pg_temp.expect_error(format($q$select set_event_host(%s, %s, true)$q$, e, m4), 'NOT_FOUND');
  perform set_event_host(e, m2, true);
  perform set_event_host(e, m1, false);
  perform pg_temp.expect_error(format($q$select set_event_host(%s, %s, false)$q$, e, m2), 'LAST_HOST');
  perform pg_temp.expect_error(format($q$select remove_event_member(%s, %s)$q$, e, m3), 'MEMBER_HAS_BILLS');
  perform pg_temp.expect_error(format($q$select remove_event_member(%s, %s)$q$, e, m1), 'MEMBER_HAS_BILLS');
  perform pg_temp.expect_error(format($q$select remove_event_member(%s, %s)$q$, e, m4), 'NOT_FOUND');
  perform join_event(m4, 'INVITE01');
  perform remove_event_member(e, m4);
  perform pg_temp.assert(not exists (select 1 from event_member where event_id = e and member_id = m4), 'member removed');

  -- 直接刪除成員資料列也會被外鍵擋住（PG18 起 RESTRICT 回 23001，之前是 23503）
  perform pg_temp.expect_error(format($q$delete from event_member where event_id = %s and member_id = %s$q$, e, m3),
                               '23503|23001');

  -- ---- 刪除帳單與活動 ----
  perform pg_temp.expect_error(format($q$select delete_event(%s)$q$, e), 'EVENT_HAS_BILLS');
  perform pg_temp.expect_error(format($q$select delete_bill(%s, %s)$q$, m1, b), 'FORBIDDEN');
  perform pg_temp.expect_error(format($q$select delete_bill(%s, %s)$q$, m4, b), 'NOT_FOUND');
  perform delete_bill(m2, b);
  perform delete_bill(m3, b2);
  perform pg_temp.assert(not exists (select 1 from bill_member where event_id = e), 'shares cascade');
  perform remove_event_member(e, m3);   -- 帳單刪除後可以移除
  perform update_event(e, '{"currency":"JPY"}');   -- 沒有帳單時可以改幣別
  perform pg_temp.assert((select currency from event where event_id = e) = 'JPY', 'currency changed');
  perform delete_event(e);
  perform pg_temp.assert(not exists (select 1 from event_member where event_id = e), 'members cascade');
  perform pg_temp.expect_error(format($q$select delete_event(%s)$q$, e), 'NOT_FOUND');
end;
$$;

-- ---- 權限：前端角色不能讀表或呼叫函式；service_role 可以呼叫函式 ----
do $$
begin
  perform pg_temp.assert((select bool_and(relrowsecurity) from pg_class
                          where relnamespace = 'public'::regnamespace and relkind = 'r'), 'RLS on all tables');
  perform pg_temp.assert(not exists (select 1 from pg_policies where schemaname = 'public'), 'no policies');
  perform pg_temp.assert(not has_table_privilege('anon', 'public.bill', 'select'), 'anon cannot read bill');
  perform pg_temp.assert(not has_table_privilege('authenticated', 'public.member', 'select'), 'authenticated cannot read member');
  perform pg_temp.assert(not has_function_privilege('anon', 'public.delete_event(bigint)', 'execute'), 'anon cannot call fn');
  perform pg_temp.assert(not has_function_privilege('authenticated',
    'public.save_bill(bigint,bigint,bigint,text,bigint,bigint,boolean,jsonb,text,text)', 'execute'), 'auth cannot call fn');
  perform pg_temp.assert(has_function_privilege('service_role', 'public.create_event(bigint,text,text,text,date,date,time,time,bigint[],text)', 'execute'), 'service_role can call');
  perform pg_temp.assert(has_function_privilege('service_role', 'public._assert_categories(bigint[])', 'execute'), 'service_role helper');
  perform pg_temp.assert((select bool_and(has_table_privilege('service_role', c.oid, 'select,insert,update,delete'))
                          from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'),
                         'service_role can read and write every table');
  perform pg_temp.assert((select bool_and(has_sequence_privilege('service_role', c.oid, 'usage'))
                          from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'),
                         'service_role can use every sequence');
  perform pg_temp.assert((select not public and file_size_limit = 5242880 from storage.buckets where id = 'bill-images'),
                         'private bucket');
end;
$$;

rollback;
\echo 'schema tests ok'
