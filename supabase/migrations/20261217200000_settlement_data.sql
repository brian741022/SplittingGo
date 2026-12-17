-- 揪團分帳：結算所需的原始資料
-- 結算每次即時計算，不寫入資料庫；計算邏輯在 API（lib/settlement.ts），這裡只負責一次取齊資料。
-- 成員權限由 API 先檢查。

create or replace function public.settlement_data(p_event_id bigint)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'currency', e.currency,
    'member_ids', coalesce(
      (select jsonb_agg(em.member_id order by em.member_id)
       from public.event_member em where em.event_id = e.event_id),
      '[]'::jsonb),
    'bills', coalesce(
      (select jsonb_agg(jsonb_build_object(
          'payer_id', b.payer_id,
          'total', b.total,
          'is_equal', b.is_equal,
          'shares', (select jsonb_agg(jsonb_build_object('member_id', bm.member_id, 'charge', bm.charge)
                                      order by bm.member_id)
                     from public.bill_member bm where bm.bill_id = b.bill_id))
        order by b.bill_id)
       from public.bill b where b.event_id = e.event_id),
      '[]'::jsonb)
  )
  from public.event e
  where e.event_id = p_event_id;
$$;

revoke execute on function public.settlement_data(bigint) from public, anon, authenticated;
grant execute on function public.settlement_data(bigint) to service_role;
