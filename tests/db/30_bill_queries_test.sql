-- 帳單查詢的測試。全部在一個交易內，結束時回滾。
begin;

create function pg_temp.assert(p_ok boolean, p_msg text)
returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'assertion failed: %', p_msg; end if;
end;
$$;

insert into member (line_user_id, display_name) select 'B' || i, 'b' || i from generate_series(1, 3) i;

do $$
declare
  m1 bigint := (select member_id from member where line_user_id = 'B1');
  m2 bigint := (select member_id from member where line_user_id = 'B2');
  m3 bigint := (select member_id from member where line_user_id = 'B3');
  e bigint;
  b1 bigint; b2 bigint; b3 bigint;
  ids bigint[];
  r record;
begin
  e := create_event(m1, '東京', 'BBBBBBBB1', p_currency => 'JPY');
  perform update_event(e, '{"is_published":true}');
  perform join_event(m2, 'BBBBBBBB1');

  b1 := save_bill(m1, e, null, '拉麵', m1, 2000, true, format('[{"member_id":%s},{"member_id":%s}]', m2, m1)::jsonb);
  b2 := save_bill(m2, e, null, '車票', m2, 900, false,
                  format('[{"member_id":%s,"charge":600},{"member_id":%s,"charge":300}]', m1, m2)::jsonb);
  b3 := save_bill(m2, e, null, '咖啡', m2, 500, true, format('[{"member_id":%s}]', m2)::jsonb, '好喝', 'events/1/x.jpg');

  -- ---- get_bill ----
  select * into r from get_bill(m2, b1);
  perform pg_temp.assert(r.currency = 'JPY' and r.is_equal and r.total = 2000 and r.created_by = m1, 'bill fields');
  perform pg_temp.assert(r.shares = jsonb_build_array(
    jsonb_build_object('member_id', least(m1, m2), 'charge', null),
    jsonb_build_object('member_id', greatest(m1, m2), 'charge', null)), format('shares sorted %s', r.shares));
  select * into r from get_bill(m1, b2);
  perform pg_temp.assert((r.shares -> 0 ->> 'charge')::int + (r.shares -> 1 ->> 'charge')::int = 900, 'custom charges');
  select * into r from get_bill(m1, b3);
  perform pg_temp.assert(r.content = '好喝' and r.image_path = 'events/1/x.jpg', 'content and image');
  perform pg_temp.assert(not exists (select 1 from get_bill(m3, b1)), 'outsider sees nothing');
  perform pg_temp.assert(not exists (select 1 from get_bill(m1, -1)), 'missing bill');

  -- ---- list_bills ----
  select array_agg(bill_id) into ids from list_bills(e, 20);
  perform pg_temp.assert(ids = array[b3, b2, b1], 'newest first');
  select array_agg(bill_id) into ids from list_bills(e, 20, p_payer_id => m2);
  perform pg_temp.assert(ids = array[b3, b2], 'filter payer');
  select array_agg(bill_id) into ids from list_bills(e, 20, p_share_member_id => m1);
  perform pg_temp.assert(ids = array[b2, b1], 'filter share member');
  select array_agg(bill_id) into ids from list_bills(e, 1);
  perform pg_temp.assert(ids = array[b3], 'limit');
  select array_agg(bill_id) into ids from list_bills(e, 5, p_after_id => b3);
  perform pg_temp.assert(ids = array[b2, b1], 'cursor');
end;
$$;

rollback;
\echo 'bill query tests ok'
