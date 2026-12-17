-- 揪團分帳：活動與成員的查詢
-- 可見性規則集中在這裡：
--   - 非成員看不到活動（回傳空結果，API 回 404）
--   - 未發布的活動只有主揪看得到

-- ---------------------------------------------------------------------------
-- 登入者在某活動的身分。看不到時回傳空結果
-- ---------------------------------------------------------------------------
create or replace function public.event_access(p_member_id bigint, p_event_id bigint)
returns table (is_host boolean, is_published boolean)
language sql
stable
set search_path = ''
as $$
  select em.is_host, e.is_published
  from public.event e
  join public.event_member em on em.event_id = e.event_id and em.member_id = p_member_id
  where e.event_id = p_event_id
    and (e.is_published or em.is_host);
$$;

-- ---------------------------------------------------------------------------
-- 活動列表與單筆共用的欄位。invite_code 只給主揪
-- ---------------------------------------------------------------------------
create or replace function public._visible_events(p_member_id bigint)
returns table (
  event_id     bigint,
  title        text,
  content      text,
  start_day    date,
  end_day      date,
  start_time   time,
  end_time     time,
  currency     text,
  category_ids bigint[],
  is_published boolean,
  is_host      boolean,
  member_count int,
  invite_code  text,
  create_time  timestamptz,
  update_time  timestamptz
)
language sql
stable
set search_path = ''
as $$
  select
    e.event_id,
    e.title,
    e.content,
    e.start_day,
    e.end_day,
    e.start_time,
    e.end_time,
    e.currency::text,
    coalesce(
      (select array_agg(ce.category_id order by ce.category_id)
       from public.category_event ce where ce.event_id = e.event_id),
      '{}'::bigint[]
    ),
    e.is_published,
    me.is_host,
    (select count(*)::int from public.event_member c where c.event_id = e.event_id),
    case when me.is_host then e.invite_code end,
    e.create_time,
    e.update_time
  from public.event e
  join public.event_member me on me.event_id = e.event_id and me.member_id = p_member_id
  where e.is_published or me.is_host;
$$;

create or replace function public.get_event(p_member_id bigint, p_event_id bigint)
returns table (
  event_id bigint, title text, content text, start_day date, end_day date, start_time time, end_time time,
  currency text, category_ids bigint[], is_published boolean, is_host boolean, member_count int,
  invite_code text, create_time timestamptz, update_time timestamptz
)
language sql
stable
set search_path = ''
as $$
  select * from public._visible_events(p_member_id) v where v.event_id = p_event_id;
$$;

-- ---------------------------------------------------------------------------
-- 我參加的活動：依開始日期由新到舊，沒有開始日期的排最後，同日依 event_id 由大到小
-- 以 (p_after_day, p_after_id) 為游標，取其後的資料；p_after_id 為 null 表示第一頁
-- ---------------------------------------------------------------------------
create or replace function public.list_events(
  p_member_id    bigint,
  p_limit        int,
  p_category_id  bigint  default null,
  p_is_published boolean default null,
  p_after_day    date    default null,
  p_after_id     bigint  default null
)
returns table (
  event_id bigint, title text, content text, start_day date, end_day date, start_time time, end_time time,
  currency text, category_ids bigint[], is_published boolean, is_host boolean, member_count int,
  invite_code text, create_time timestamptz, update_time timestamptz
)
language sql
stable
set search_path = ''
as $$
  select *
  from public._visible_events(p_member_id) v
  where (p_category_id is null or p_category_id = any (v.category_ids))
    and (p_is_published is null or v.is_published = p_is_published)
    and (
      p_after_id is null
      or (p_after_day is not null and (
            v.start_day < p_after_day
            or (v.start_day = p_after_day and v.event_id < p_after_id)
            or v.start_day is null))
      or (p_after_day is null and v.start_day is null and v.event_id < p_after_id)
    )
  order by v.start_day desc nulls last, v.event_id desc
  limit least(greatest(p_limit, 1), 101);
$$;

-- ---------------------------------------------------------------------------
-- 活動成員：依加入時間排列，同時間依 member_id
-- ---------------------------------------------------------------------------
create or replace function public.list_event_members(
  p_event_id   bigint,
  p_limit      int,
  p_after_time timestamptz default null,
  p_after_id   bigint      default null
)
returns table (
  member_id    bigint,
  display_name text,
  picture_url  text,
  is_host      boolean,
  join_time    timestamptz
)
language sql
stable
set search_path = ''
as $$
  select m.member_id, m.display_name, m.picture_url, em.is_host, em.join_time
  from public.event_member em
  join public.member m on m.member_id = em.member_id
  where em.event_id = p_event_id
    and (p_after_id is null or (em.join_time, em.member_id) > (p_after_time, p_after_id))
  order by em.join_time, em.member_id
  limit least(greatest(p_limit, 1), 101);
$$;

create or replace function public.get_event_member(p_event_id bigint, p_member_id bigint)
returns table (
  member_id    bigint,
  display_name text,
  picture_url  text,
  is_host      boolean,
  join_time    timestamptz
)
language sql
stable
set search_path = ''
as $$
  select m.member_id, m.display_name, m.picture_url, em.is_host, em.join_time
  from public.event_member em
  join public.member m on m.member_id = em.member_id
  where em.event_id = p_event_id and em.member_id = p_member_id;
$$;

-- ---------------------------------------------------------------------------
-- 只有伺服器（service_role）可以呼叫
-- ---------------------------------------------------------------------------
revoke execute on function public.event_access(bigint, bigint) from public, anon, authenticated;
revoke execute on function public._visible_events(bigint) from public, anon, authenticated;
revoke execute on function public.get_event(bigint, bigint) from public, anon, authenticated;
revoke execute on function public.list_events(bigint, int, bigint, boolean, date, bigint) from public, anon, authenticated;
revoke execute on function public.list_event_members(bigint, int, timestamptz, bigint) from public, anon, authenticated;
revoke execute on function public.get_event_member(bigint, bigint) from public, anon, authenticated;

grant execute on function public.event_access(bigint, bigint) to service_role;
grant execute on function public._visible_events(bigint) to service_role;
grant execute on function public.get_event(bigint, bigint) to service_role;
grant execute on function public.list_events(bigint, int, bigint, boolean, date, bigint) to service_role;
grant execute on function public.list_event_members(bigint, int, timestamptz, bigint) to service_role;
grant execute on function public.get_event_member(bigint, bigint) to service_role;
