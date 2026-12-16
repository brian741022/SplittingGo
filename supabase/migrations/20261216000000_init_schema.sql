-- 揪團分帳：初始資料表
-- 所有資料表開啟 RLS 且不建立政策，前端（anon / authenticated）無法直接讀寫，
-- 只有伺服器端以 secret key（service_role）存取。

-- ---------------------------------------------------------------------------
-- 共用：自動更新 update_time
-- ---------------------------------------------------------------------------
create or replace function public.set_update_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.update_time := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- member：LINE 使用者
-- ---------------------------------------------------------------------------
create table public.member (
  member_id      bigint generated always as identity primary key,
  line_user_id   text not null unique,
  display_name   text not null,
  picture_url    text,
  status_message text,
  create_time    timestamptz not null default now(),
  update_time    timestamptz not null default now()
);

create trigger member_set_update_time
  before update on public.member
  for each row execute function public.set_update_time();

-- ---------------------------------------------------------------------------
-- event：活動。幣別設在活動層級，同一活動的帳單都用這個幣別
-- ---------------------------------------------------------------------------
create table public.event (
  event_id     bigint generated always as identity primary key,
  title        text not null check (char_length(btrim(title)) between 1 and 100),
  content      text,
  start_day    date,
  end_day      date,
  start_time   time,
  end_time     time,
  currency     char(3) not null default 'TWD' check (currency ~ '^[A-Z]{3}$'),
  is_published boolean not null default false,
  invite_code  text not null unique check (invite_code ~ '^[A-Z0-9]{8,16}$'),
  create_time  timestamptz not null default now(),
  update_time  timestamptz not null default now(),
  -- 有時間就要有日期
  constraint event_start_time_needs_day check (start_time is null or start_day is not null),
  constraint event_end_time_needs_day   check (end_time is null or end_day is not null),
  -- 結束不可早於開始（台北時間，日期 + 時間比較；未填時間視為當天 00:00）
  constraint event_end_after_start check (
    start_day is null or end_day is null
    or (end_day + coalesce(end_time, time '00:00')) >= (start_day + coalesce(start_time, time '00:00'))
  )
);

create trigger event_set_update_time
  before update on public.event
  for each row execute function public.set_update_time();

-- 發布後不可改回未發布；已有帳單時不可更改幣別（同一活動只有一種幣別）
create or replace function public.event_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_published and not new.is_published then
    raise exception 'EVENT_ALREADY_PUBLISHED';
  end if;
  if new.currency is distinct from old.currency
     and exists (select 1 from public.bill where event_id = new.event_id) then
    raise exception 'EVENT_HAS_BILLS';
  end if;
  return new;
end;
$$;

create trigger event_guard_update
  before update of is_published, currency on public.event
  for each row execute function public.event_guard_update();

-- ---------------------------------------------------------------------------
-- event_member：活動成員
-- ---------------------------------------------------------------------------
create table public.event_member (
  event_id  bigint not null references public.event (event_id) on delete cascade,
  member_id bigint not null references public.member (member_id) on delete restrict,
  is_host   boolean not null default false,
  join_time timestamptz not null default now(),
  primary key (event_id, member_id)
);

create index event_member_member_id_idx on public.event_member (member_id);

-- ---------------------------------------------------------------------------
-- category：分類樹（只用 parent 表示上下層）
-- ---------------------------------------------------------------------------
create table public.category (
  category_id bigint generated always as identity primary key,
  name        text not null check (char_length(btrim(name)) between 1 and 50),
  parent      bigint references public.category (category_id) on delete restrict,
  is_delete   boolean not null default false,
  check (parent is null or parent <> category_id)
);

create index category_parent_idx on public.category (parent);

-- ---------------------------------------------------------------------------
-- category_event：活動分類
-- ---------------------------------------------------------------------------
create table public.category_event (
  category_id bigint not null references public.category (category_id) on delete restrict,
  event_id    bigint not null references public.event (event_id) on delete cascade,
  primary key (category_id, event_id)
);

create index category_event_event_id_idx on public.category_event (event_id);

-- ---------------------------------------------------------------------------
-- bill：帳單
-- 付款人與建立者必須是活動成員（複合外鍵），所以成員有帳單紀錄時無法被移除。
-- 活動有帳單時無法刪除（on delete restrict）。
-- ---------------------------------------------------------------------------
create table public.bill (
  bill_id     bigint generated always as identity primary key,
  event_id    bigint not null references public.event (event_id) on delete restrict,
  title       text not null check (char_length(btrim(title)) between 1 and 100),
  payer_id    bigint not null,
  created_by  bigint not null,
  total       bigint not null check (total > 0),
  is_equal    boolean not null,
  content     text,
  image_path  text,
  create_time timestamptz not null default now(),
  update_time timestamptz not null default now(),
  unique (bill_id, event_id),
  foreign key (event_id, payer_id)   references public.event_member (event_id, member_id) on delete restrict,
  foreign key (event_id, created_by) references public.event_member (event_id, member_id) on delete restrict
);

create index bill_event_id_idx   on public.bill (event_id, bill_id desc);
create index bill_payer_id_idx   on public.bill (event_id, payer_id);
create index bill_created_by_idx on public.bill (event_id, created_by);

create trigger bill_set_update_time
  before update on public.bill
  for each row execute function public.set_update_time();

-- ---------------------------------------------------------------------------
-- bill_member：分攤明細
-- 均分帳單 charge 為 null；自訂帳單 charge 為該人應付金額（最小單位）。
-- event_id 冗餘存放，用複合外鍵保證分攤者是同一活動的成員。
-- ---------------------------------------------------------------------------
create table public.bill_member (
  bill_id   bigint not null,
  event_id  bigint not null,
  member_id bigint not null,
  charge    bigint check (charge is null or charge >= 0),
  primary key (bill_id, member_id),
  foreign key (bill_id, event_id)   references public.bill (bill_id, event_id) on delete cascade,
  foreign key (event_id, member_id) references public.event_member (event_id, member_id) on delete restrict
);

create index bill_member_member_idx on public.bill_member (event_id, member_id);

-- ---------------------------------------------------------------------------
-- RLS：全部開啟，不建立任何政策
-- ---------------------------------------------------------------------------
alter table public.member         enable row level security;
alter table public.event          enable row level security;
alter table public.event_member   enable row level security;
alter table public.category       enable row level security;
alter table public.category_event enable row level security;
alter table public.bill           enable row level security;
alter table public.bill_member    enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on function public.set_update_time()         from public, anon, authenticated;
revoke execute on function public.event_guard_update() from public, anon, authenticated;
