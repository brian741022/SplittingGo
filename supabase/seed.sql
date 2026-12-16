-- 本機 `supabase db reset` 用的範例分類。正式環境的分類由管理者在 Supabase 後台維護。
insert into public.category (name) values ('旅遊'), ('聚餐'), ('運動');
insert into public.category (name, parent)
select '國內旅遊', category_id from public.category where name = '旅遊';
