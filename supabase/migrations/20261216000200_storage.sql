-- 帳單圖片：私有 bucket，上限 5 MB，只接受 JPEG、PNG、WebP。
-- 前端以 API 發的簽名網址上傳，storage.objects 不建立任何政策。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bill-images', 'bill-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public             = excluded.public,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
