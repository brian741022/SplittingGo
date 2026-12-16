-- 揪團分帳：需要「全部成功或全部取消」的操作
-- 錯誤以 raise exception '<CODE>' 回報（SQLSTATE P0001），API 依訊息對應到 HTTP 錯誤：
--   NOT_FOUND, FORBIDDEN, VALIDATION_ERROR, EVENT_NOT_PUBLISHED, EVENT_ALREADY_PUBLISHED,
--   EVENT_HAS_BILLS, MEMBER_HAS_BILLS, LAST_HOST, SHARES_MISMATCH, NOT_EVENT_MEMBER
-- 權限（是否為成員、主揪）由 API 先檢查；這裡再檢查資料一致性與帳單建立者。

-- ---------------------------------------------------------------------------
-- 內部：檢查分類存在且未刪除
-- ---------------------------------------------------------------------------
create or replace function public._assert_categories(p_category_ids bigint[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_category_ids is null then
    return;
  end if;
  if exists (
    select 1
    from unnest(p_category_ids) as c(id)
    left join public.category cat on cat.category_id = c.id and not cat.is_delete
    where cat.category_id is null
  ) then
    raise exception 'VALIDATION_ERROR' using detail = 'category_ids';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 建立活動：寫入活動、建立者成為主揪、寫入分類
-- ---------------------------------------------------------------------------
create or replace function public.create_event(
  p_member_id    bigint,
  p_title        text,
  p_invite_code  text,
  p_content      text   default null,
  p_start_day    date   default null,
  p_end_day      date   default null,
  p_start_time   time   default null,
  p_end_time     time   default null,
  p_category_ids bigint[] default null,
  p_currency     text   default 'TWD'
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_event_id bigint;
begin
  perform public._assert_categories(p_category_ids);

  insert into public.event (title, content, start_day, end_day, start_time, end_time, currency, invite_code)
  values (btrim(p_title), p_content, p_start_day, p_end_day, p_start_time, p_end_time,
          coalesce(p_currency, 'TWD'), p_invite_code)
  returning event_id into v_event_id;

  insert into public.event_member (event_id, member_id, is_host)
  values (v_event_id, p_member_id, true);

  if p_category_ids is not null then
    insert into public.category_event (category_id, event_id)
    select distinct c, v_event_id from unnest(p_category_ids) as c;
  end if;

  return v_event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 修改活動：只更新 p_fields 內有的欄位；p_category_ids 不為 null 時取代全部分類
-- p_fields 可含 title, content, start_day, end_day, start_time, end_time, currency, is_published
-- 已有帳單時不可改幣別（EVENT_HAS_BILLS），發布後不可撤回（EVENT_ALREADY_PUBLISHED）
-- ---------------------------------------------------------------------------
create or replace function public.update_event(
  p_event_id     bigint,
  p_fields       jsonb,
  p_category_ids bigint[] default null
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public._assert_categories(p_category_ids);

  update public.event e set
    title        = case when p_fields ? 'title'        then btrim(p_fields->>'title')             else e.title end,
    content      = case when p_fields ? 'content'      then p_fields->>'content'                  else e.content end,
    start_day    = case when p_fields ? 'start_day'    then (p_fields->>'start_day')::date        else e.start_day end,
    end_day      = case when p_fields ? 'end_day'      then (p_fields->>'end_day')::date          else e.end_day end,
    start_time   = case when p_fields ? 'start_time'   then (p_fields->>'start_time')::time       else e.start_time end,
    end_time     = case when p_fields ? 'end_time'     then (p_fields->>'end_time')::time         else e.end_time end,
    currency     = case when p_fields ? 'currency'     then p_fields->>'currency'                 else e.currency end,
    is_published = case when p_fields ? 'is_published' then (p_fields->>'is_published')::boolean else e.is_published end
  where e.event_id = p_event_id;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if p_category_ids is not null then
    delete from public.category_event where event_id = p_event_id;
    insert into public.category_event (category_id, event_id)
    select distinct c, p_event_id from unnest(p_category_ids) as c;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 刪除活動：仍有帳單時拒絕
-- ---------------------------------------------------------------------------
create or replace function public.delete_event(p_event_id bigint)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.event where event_id = p_event_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if exists (select 1 from public.bill where event_id = p_event_id) then
    raise exception 'EVENT_HAS_BILLS';
  end if;

  delete from public.event where event_id = p_event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 憑邀請碼加入已發布的活動；已加入者不重複加入。回傳 event_id
-- ---------------------------------------------------------------------------
create or replace function public.join_event(p_member_id bigint, p_invite_code text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_event public.event%rowtype;
begin
  select * into v_event from public.event where invite_code = upper(btrim(p_invite_code));
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if not v_event.is_published then
    raise exception 'EVENT_NOT_PUBLISHED';
  end if;

  insert into public.event_member (event_id, member_id, is_host)
  values (v_event.event_id, p_member_id, false)
  on conflict (event_id, member_id) do nothing;

  return v_event.event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 設定或取消主揪：至少保留一位主揪
-- ---------------------------------------------------------------------------
create or replace function public.set_event_host(p_event_id bigint, p_member_id bigint, p_is_host boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_is_host boolean;
begin
  -- 鎖住活動，讓同一活動的主揪異動依序執行
  perform 1 from public.event where event_id = p_event_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  select is_host into v_is_host
  from public.event_member
  where event_id = p_event_id and member_id = p_member_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if v_is_host and not p_is_host
     and (select count(*) from public.event_member where event_id = p_event_id and is_host) <= 1 then
    raise exception 'LAST_HOST';
  end if;

  update public.event_member
  set is_host = p_is_host
  where event_id = p_event_id and member_id = p_member_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 移除成員或自行退出：有帳單紀錄或是最後一位主揪時拒絕
-- ---------------------------------------------------------------------------
create or replace function public.remove_event_member(p_event_id bigint, p_member_id bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_is_host boolean;
begin
  perform 1 from public.event where event_id = p_event_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  select is_host into v_is_host
  from public.event_member
  where event_id = p_event_id and member_id = p_member_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if exists (
    select 1 from public.bill
    where event_id = p_event_id and (payer_id = p_member_id or created_by = p_member_id)
  ) or exists (
    select 1 from public.bill_member
    where event_id = p_event_id and member_id = p_member_id
  ) then
    raise exception 'MEMBER_HAS_BILLS';
  end if;

  if v_is_host
     and (select count(*) from public.event_member where event_id = p_event_id and is_host) <= 1 then
    raise exception 'LAST_HOST';
  end if;

  delete from public.event_member where event_id = p_event_id and member_id = p_member_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 新增（p_bill_id 為 null）或整筆更新帳單與分攤。回傳 bill_id
-- p_split：[{ "member_id": 1, "charge": 500 }, ...]；均分時 charge 省略或忽略
-- 更新時 p_event_id 會被忽略，以帳單原本的活動為準；created_by 不變
-- ---------------------------------------------------------------------------
create or replace function public.save_bill(
  p_actor_id   bigint,
  p_event_id   bigint,
  p_bill_id    bigint,
  p_title      text,
  p_payer_id   bigint,
  p_total      bigint,
  p_is_equal   boolean,
  p_split      jsonb,
  p_content    text default null,
  p_image_path text default null
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_event_id     bigint;
  v_created_by   bigint;
  v_is_published boolean;
  v_bill_id      bigint;
  v_count        int;
  v_distinct     int;
  v_sum          numeric;
  v_null_charges int;
begin
  if p_bill_id is null then
    v_event_id := p_event_id;
  else
    select event_id, created_by into v_event_id, v_created_by
    from public.bill where bill_id = p_bill_id
    for update;
    if not found then
      raise exception 'NOT_FOUND';
    end if;
  end if;

  select is_published into v_is_published from public.event where event_id = v_event_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  -- 呼叫者必須是活動成員（非成員一律當作不存在）
  if not exists (select 1 from public.event_member where event_id = v_event_id and member_id = p_actor_id) then
    raise exception 'NOT_FOUND';
  end if;

  if not v_is_published then
    raise exception 'EVENT_NOT_PUBLISHED';
  end if;

  if p_bill_id is not null and v_created_by <> p_actor_id then
    raise exception 'FORBIDDEN';
  end if;

  -- 分攤格式
  if p_split is null or jsonb_typeof(p_split) <> 'array' then
    raise exception 'VALIDATION_ERROR' using detail = 'split';
  end if;

  select count(*),
         count(distinct (s->>'member_id')::bigint),
         sum((s->>'charge')::numeric),
         count(*) filter (where s->'charge' is null or jsonb_typeof(s->'charge') = 'null')
  into v_count, v_distinct, v_sum, v_null_charges
  from jsonb_array_elements(p_split) as s;

  if v_count = 0 or v_distinct <> v_count then
    raise exception 'VALIDATION_ERROR' using detail = 'split';
  end if;

  -- 付款人與分攤者都必須是活動成員
  if not exists (select 1 from public.event_member where event_id = v_event_id and member_id = p_payer_id)
     or exists (
       select 1
       from jsonb_array_elements(p_split) as s
       left join public.event_member em
         on em.event_id = v_event_id and em.member_id = (s->>'member_id')::bigint
       where em.member_id is null
     ) then
    raise exception 'NOT_EVENT_MEMBER';
  end if;

  if not p_is_equal then
    if v_null_charges > 0 then
      raise exception 'VALIDATION_ERROR' using detail = 'split';
    end if;
    if v_sum <> p_total then
      raise exception 'SHARES_MISMATCH';
    end if;
  end if;

  if p_bill_id is null then
    insert into public.bill (event_id, title, payer_id, created_by, total, is_equal, content, image_path)
    values (v_event_id, btrim(p_title), p_payer_id, p_actor_id, p_total, p_is_equal, p_content, p_image_path)
    returning bill_id into v_bill_id;
  else
    v_bill_id := p_bill_id;
    update public.bill set
      title      = btrim(p_title),
      payer_id   = p_payer_id,
      total      = p_total,
      is_equal   = p_is_equal,
      content    = p_content,
      image_path = p_image_path
    where bill_id = v_bill_id;
    delete from public.bill_member where bill_id = v_bill_id;
  end if;

  insert into public.bill_member (bill_id, event_id, member_id, charge)
  select v_bill_id,
         v_event_id,
         (s->>'member_id')::bigint,
         case when p_is_equal then null else (s->>'charge')::bigint end
  from jsonb_array_elements(p_split) as s;

  return v_bill_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 刪除帳單：只限建立者
-- ---------------------------------------------------------------------------
create or replace function public.delete_bill(p_actor_id bigint, p_bill_id bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event_id   bigint;
  v_created_by bigint;
begin
  select event_id, created_by into v_event_id, v_created_by
  from public.bill where bill_id = p_bill_id
  for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if not exists (select 1 from public.event_member where event_id = v_event_id and member_id = p_actor_id) then
    raise exception 'NOT_FOUND';
  end if;

  if v_created_by <> p_actor_id then
    raise exception 'FORBIDDEN';
  end if;

  delete from public.bill where bill_id = p_bill_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 只有伺服器（service_role）可以呼叫
-- ---------------------------------------------------------------------------
revoke execute on function public._assert_categories(bigint[]) from public, anon, authenticated;
revoke execute on function public.create_event(bigint, text, text, text, date, date, time, time, bigint[], text) from public, anon, authenticated;
revoke execute on function public.update_event(bigint, jsonb, bigint[]) from public, anon, authenticated;
revoke execute on function public.delete_event(bigint) from public, anon, authenticated;
revoke execute on function public.join_event(bigint, text) from public, anon, authenticated;
revoke execute on function public.set_event_host(bigint, bigint, boolean) from public, anon, authenticated;
revoke execute on function public.remove_event_member(bigint, bigint) from public, anon, authenticated;
revoke execute on function public.save_bill(bigint, bigint, bigint, text, bigint, bigint, boolean, jsonb, text, text) from public, anon, authenticated;
revoke execute on function public.delete_bill(bigint, bigint) from public, anon, authenticated;

grant execute on function public._assert_categories(bigint[]) to service_role;
grant execute on function public.create_event(bigint, text, text, text, date, date, time, time, bigint[], text) to service_role;
grant execute on function public.update_event(bigint, jsonb, bigint[]) to service_role;
grant execute on function public.delete_event(bigint) to service_role;
grant execute on function public.join_event(bigint, text) to service_role;
grant execute on function public.set_event_host(bigint, bigint, boolean) to service_role;
grant execute on function public.remove_event_member(bigint, bigint) to service_role;
grant execute on function public.save_bill(bigint, bigint, bigint, text, bigint, bigint, boolean, jsonb, text, text) to service_role;
grant execute on function public.delete_bill(bigint, bigint) to service_role;
