-- 揪團分帳：帳單查詢
-- 帳單只對活動成員可見；帳單只會存在於已發布的活動，所以只需檢查成員身分。
-- 金額幣別即活動幣別（event.currency）。

create or replace function public._bill_rows()
returns table (
  bill_id     bigint,
  event_id    bigint,
  title       text,
  payer_id    bigint,
  currency    text,
  total       bigint,
  content     text,
  image_path  text,
  is_equal    boolean,
  shares      jsonb,
  created_by  bigint,
  create_time timestamptz,
  update_time timestamptz
)
language sql
stable
set search_path = ''
as $$
  select
    b.bill_id,
    b.event_id,
    b.title,
    b.payer_id,
    e.currency::text,
    b.total,
    b.content,
    b.image_path,
    b.is_equal,
    coalesce(
      (select jsonb_agg(jsonb_build_object('member_id', bm.member_id, 'charge', bm.charge) order by bm.member_id)
       from public.bill_member bm where bm.bill_id = b.bill_id),
      '[]'::jsonb
    ),
    b.created_by,
    b.create_time,
    b.update_time
  from public.bill b
  join public.event e on e.event_id = b.event_id;
$$;

-- ---------------------------------------------------------------------------
-- 單筆帳單：呼叫者必須是該活動成員，否則回傳空結果
-- ---------------------------------------------------------------------------
create or replace function public.get_bill(p_member_id bigint, p_bill_id bigint)
returns table (
  bill_id bigint, event_id bigint, title text, payer_id bigint, currency text, total bigint, content text,
  image_path text, is_equal boolean, shares jsonb, created_by bigint, create_time timestamptz, update_time timestamptz
)
language sql
stable
set search_path = ''
as $$
  select r.*
  from public._bill_rows() r
  where r.bill_id = p_bill_id
    and exists (
      select 1 from public.event_member em
      where em.event_id = r.event_id and em.member_id = p_member_id
    );
$$;

-- ---------------------------------------------------------------------------
-- 活動的帳單：由新到舊（bill_id 由大到小）。成員權限由 API 先檢查
-- p_payer_id：付款人；p_share_member_id：分攤者
-- ---------------------------------------------------------------------------
create or replace function public.list_bills(
  p_event_id        bigint,
  p_limit           int,
  p_payer_id        bigint default null,
  p_share_member_id bigint default null,
  p_after_id        bigint default null
)
returns table (
  bill_id bigint, event_id bigint, title text, payer_id bigint, currency text, total bigint, content text,
  image_path text, is_equal boolean, shares jsonb, created_by bigint, create_time timestamptz, update_time timestamptz
)
language sql
stable
set search_path = ''
as $$
  select r.*
  from public._bill_rows() r
  where r.event_id = p_event_id
    and (p_payer_id is null or r.payer_id = p_payer_id)
    and (p_share_member_id is null or exists (
      select 1 from public.bill_member bm where bm.bill_id = r.bill_id and bm.member_id = p_share_member_id))
    and (p_after_id is null or r.bill_id < p_after_id)
  order by r.bill_id desc
  limit least(greatest(p_limit, 1), 101);
$$;

revoke execute on function public._bill_rows() from public, anon, authenticated;
revoke execute on function public.get_bill(bigint, bigint) from public, anon, authenticated;
revoke execute on function public.list_bills(bigint, int, bigint, bigint, bigint) from public, anon, authenticated;

grant execute on function public._bill_rows() to service_role;
grant execute on function public.get_bill(bigint, bigint) to service_role;
grant execute on function public.list_bills(bigint, int, bigint, bigint, bigint) to service_role;
