-- 活動與成員查詢的測試。全部在一個交易內，結束時回滾。
begin;

create function pg_temp.assert(p_ok boolean, p_msg text)
returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'assertion failed: %', p_msg; end if;
end;
$$;

insert into member (line_user_id, display_name) select 'Q' || i, 'q' || i from generate_series(1, 3) i;
insert into category (name) values ('露營'), ('單車');

do $$
declare
  m1 bigint := (select member_id from member where line_user_id = 'Q1');
  m2 bigint := (select member_id from member where line_user_id = 'Q2');
  m3 bigint := (select member_id from member where line_user_id = 'Q3');
  c1 bigint := (select category_id from category where name = '露營');
  c2 bigint := (select category_id from category where name = '單車');
  e_a bigint; e_b bigint; e_c bigint; e_d bigint; e_draft bigint;
  ids bigint[];
  r record;
begin
  -- m1 主揪 4 個已發布活動 + 1 個草稿
  e_a := create_event(m1, 'A', 'QAAAAAAA1', null, '2027-01-10', p_category_ids => array[c1]);
  e_b := create_event(m1, 'B', 'QAAAAAAA2', null, '2027-03-01', p_category_ids => array[c1, c2]);
  e_c := create_event(m1, 'C', 'QAAAAAAA3', null, '2027-01-10');
  e_d := create_event(m1, 'D', 'QAAAAAAA4');                       -- 沒有開始日期
  e_draft := create_event(m1, 'Draft', 'QAAAAAAA5', null, '2027-12-31');
  perform update_event(x, '{"is_published":true}') from unnest(array[e_a, e_b, e_c, e_d]) x;
  perform join_event(m2, 'QAAAAAAA1');
  perform join_event(m2, 'QAAAAAAA2');
  perform join_event(m2, 'QAAAAAAA4');

  -- ---- event_access ----
  perform pg_temp.assert((select is_host from event_access(m1, e_draft)), 'host sees draft');
  perform pg_temp.assert(not exists (select 1 from event_access(m3, e_a)), 'non-member sees nothing');
  perform pg_temp.assert((select not is_host and is_published from event_access(m2, e_a)), 'member access');

  -- ---- get_event ----
  select * into r from get_event(m1, e_b);
  perform pg_temp.assert(r.invite_code = 'QAAAAAAA2' and r.is_host and r.member_count = 2
                         and r.category_ids = array[least(c1, c2), greatest(c1, c2)] and r.currency = 'TWD',
                         'host view');
  select * into r from get_event(m2, e_b);
  perform pg_temp.assert(r.invite_code is null and not r.is_host, 'member does not see invite code');
  perform pg_temp.assert(not exists (select 1 from get_event(m3, e_b)), 'non-member gets nothing');
  perform pg_temp.assert((select category_ids = '{}' from get_event(m1, e_c)), 'empty categories');

  -- ---- list_events：排序與草稿 ----
  select array_agg(event_id) into ids from list_events(m1, 20);
  perform pg_temp.assert(ids = array[e_draft, e_b, e_c, e_a, e_d], format('host order %s', ids));
  select array_agg(event_id) into ids from list_events(m2, 20);
  perform pg_temp.assert(ids = array[e_b, e_a, e_d], format('member order %s', ids));
  select array_agg(event_id) into ids from list_events(m1, 20, p_is_published => false);
  perform pg_temp.assert(ids = array[e_draft], 'filter unpublished');
  select array_agg(event_id) into ids from list_events(m1, 20, p_category_id => c1);
  perform pg_temp.assert(ids = array[e_b, e_a], 'filter category');
  perform pg_temp.assert(not exists (select 1 from list_events(m3, 20)), 'no events for outsider');

  -- ---- list_events：游標逐頁走完，結果與一次取完相同 ----
  select array_agg(event_id) into ids from list_events(m1, 2);
  perform pg_temp.assert(ids = array[e_draft, e_b], 'page 1');
  select array_agg(event_id) into ids from list_events(m1, 2, p_after_day => '2027-03-01', p_after_id => e_b);
  perform pg_temp.assert(ids = array[e_c, e_a], format('page 2 %s', ids));
  select array_agg(event_id) into ids from list_events(m1, 2, p_after_day => '2027-01-10', p_after_id => e_a);
  perform pg_temp.assert(ids = array[e_d], format('page 3 crosses into null days %s', ids));
  perform pg_temp.assert(not exists (select 1 from list_events(m1, 2, p_after_day => null, p_after_id => e_d)),
                         'after last null-day row');

  -- ---- 成員 ----
  update event_member set join_time = '2026-12-01T00:00:00Z' where event_id = e_a;   -- 同時間時依 member_id
  select array_agg(member_id) into ids from list_event_members(e_a, 20);
  perform pg_temp.assert(ids = array[least(m1, m2), greatest(m1, m2)], 'members order');
  select array_agg(member_id) into ids from list_event_members(e_a, 1);
  perform pg_temp.assert(cardinality(ids) = 1, 'members limit');
  select array_agg(member_id) into ids
  from list_event_members(e_a, 5, '2026-12-01T00:00:00Z', least(m1, m2));
  perform pg_temp.assert(ids = array[greatest(m1, m2)], 'members cursor');
  perform pg_temp.assert((select is_host from get_event_member(e_a, m1)), 'get member');
  perform pg_temp.assert(not exists (select 1 from get_event_member(e_a, m3)), 'not a member');
end;
$$;

do $$
begin
  perform pg_temp.assert(not has_function_privilege('anon', 'public.list_events(bigint,int,bigint,boolean,date,bigint)', 'execute'), 'anon blocked');
  perform pg_temp.assert(has_function_privilege('service_role', 'public.get_event(bigint,bigint)', 'execute'), 'service_role ok');
end;
$$;

rollback;
\echo 'event query tests ok'
