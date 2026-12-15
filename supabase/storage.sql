-- NOJ 문제 그림 저장소. Supabase 대시보드 → SQL Editor에 붙여 넣고 Run.
-- 그림은 누구나 볼 수 있고(문제에 나오므로), 올리고 지우는 것은 관리자만 할 수 있다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('problem-images', 'problem-images', true, 5242880,
        array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml'])
on conflict (id) do update
  set public = true, file_size_limit = 5242880,
      allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml'];

drop policy if exists "문제 그림: 누구나 보기" on storage.objects;
create policy "문제 그림: 누구나 보기" on storage.objects for select
  using (bucket_id = 'problem-images');

drop policy if exists "문제 그림: 관리자 올리기" on storage.objects;
create policy "문제 그림: 관리자 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'problem-images' and public.is_admin());

drop policy if exists "문제 그림: 관리자 바꾸기" on storage.objects;
create policy "문제 그림: 관리자 바꾸기" on storage.objects for update to authenticated
  using (bucket_id = 'problem-images' and public.is_admin())
  with check (bucket_id = 'problem-images' and public.is_admin());

drop policy if exists "문제 그림: 관리자 지우기" on storage.objects;
create policy "문제 그림: 관리자 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'problem-images' and public.is_admin());
