-- 結算資料的測試。全部在一個交易內，結束時回滾。
begin;

create function pg_temp.assert(p_ok boolean, p_msg text)
returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'assertion failed: %', p_msg; end if;
end;
$$;

insert into member (line_user_id, display_name) select 'S' || i, 's' || i from generate_series(1, 3) i;

do $$
declare
  m1 bigint := (select member_id from member where line_user_id = 'S1');
  m2 bigint := (select member_id from member where line_user_id = 'S2');
  m3 bigint := (select member_id from member where line_user_id = 'S3');
  e bigint;
  d jsonb;
begin
  e := create_event(m1, '午餐', 'SSSSSSSS1');
  perform update_event(e, '{"is_published":true}');
  perform join_event(m2, 'SSSSSSSS1');
  perform join_event(m3, 'SSSSSSSS1');

  d := settlement_data(e);
  perform pg_temp.assert(d = jsonb_build_object('currency', 'TWD', 'member_ids', jsonb_build_array(m1, m2, m3),
                                                'bills', '[]'::jsonb), format('empty %s', d));

  perform save_bill(m1, e, null, '午餐', m1, 1000, true,
                    format('[{"member_id":%s},{"member_id":%s},{"member_id":%s}]', m3, m2, m1)::jsonb);
  perform save_bill(m2, e, null, '車資', m2, 300, false,
                    format('[{"member_id":%s,"charge":100},{"member_id":%s,"charge":200}]', m2, m3)::jsonb);
  d := settlement_data(e);
  perform pg_temp.assert(jsonb_array_length(d -> 'bills') = 2, 'two bills');
  perform pg_temp.assert(d -> 'bills' -> 0 = jsonb_build_object(
    'payer_id', m1, 'total', 1000, 'is_equal', true,
    'shares', jsonb_build_array(
      jsonb_build_object('member_id', m1, 'charge', null),
      jsonb_build_object('member_id', m2, 'charge', null),
      jsonb_build_object('member_id', m3, 'charge', null))), format('bill 1 %s', d -> 'bills' -> 0));
  perform pg_temp.assert((d -> 'bills' -> 1 -> 'shares' -> 1 ->> 'charge')::int = 200, 'custom charge');
  perform pg_temp.assert(settlement_data(-1) is null, 'missing event');
end;
$$;

rollback;
\echo 'settlement data tests ok'
