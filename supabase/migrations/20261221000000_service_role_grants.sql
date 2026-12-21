-- 伺服器（service_role）需要讀寫資料表的權限。
-- Supabase 2026-05-30 起的新專案（2026-10-30 起所有專案）不再自動把 public 的資料表授權給
-- anon、authenticated、service_role，所以這裡明確授權給 service_role。
-- 前端角色 anon、authenticated 維持沒有權限（見 init_schema 的 revoke）。
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 之後由 postgres 建立的資料表與序列也自動授權給 service_role
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
