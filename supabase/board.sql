-- NOJ 게시판. Supabase 대시보드 → SQL Editor에 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 안전하다(if not exists / or replace / drop policy if exists).
--
-- 표
--   posts     글. locked=true면 글쓴이와 관리자만 볼 수 있다. notice=true(공지)는 관리자만 만들 수 있고 목록 맨 위에 붙는다.
--   comments  댓글. 그 글을 볼 수 있는 사람만 보고 쓸 수 있다.
-- 함수
--   can_see_post(pid), board_list(…), board_post(pid)

create table if not exists public.posts (
  id bigserial primary key,
  author uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'free' check (kind in ('free', 'ask')),   -- 자유 / 건의
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 20000),
  locked boolean not null default false,    -- 비공개(글쓴이+관리자)
  notice boolean not null default false,    -- 공지(관리자만)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists posts_created on public.posts (created_at desc);
create index if not exists posts_author on public.posts (author);
alter table public.posts enable row level security;

-- 공지는 잠글 수 없다
alter table public.posts drop constraint if exists posts_notice_open;
alter table public.posts add constraint posts_notice_open check (not (notice and locked));

drop policy if exists "posts: 볼 수 있는 글만 읽기" on public.posts;
create policy "posts: 볼 수 있는 글만 읽기" on public.posts for select
  using (not locked or (select auth.uid()) = author or public.is_admin());

drop policy if exists "posts: 본인 글쓰기" on public.posts;
create policy "posts: 본인 글쓰기" on public.posts for insert to authenticated
  with check ((select auth.uid()) = author and (not notice or public.is_admin()));

drop policy if exists "posts: 본인 또는 관리자 고치기" on public.posts;
create policy "posts: 본인 또는 관리자 고치기" on public.posts for update to authenticated
  using ((select auth.uid()) = author or public.is_admin())
  with check (((select auth.uid()) = author or public.is_admin()) and (not notice or public.is_admin()));

drop policy if exists "posts: 본인 또는 관리자 지우기" on public.posts;
create policy "posts: 본인 또는 관리자 지우기" on public.posts for delete to authenticated
  using ((select auth.uid()) = author or public.is_admin());

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before update on public.posts
  for each row execute function public.touch_updated_at();

-- 잠금글의 댓글까지 한 번에 가리기 위한 판정 함수
create or replace function public.can_see_post(pid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts p
    where p.id = pid and (not p.locked or p.author = auth.uid() or public.is_admin())
  );
$$;
grant execute on function public.can_see_post(bigint) to anon, authenticated;

create table if not exists public.comments (
  id bigserial primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  author uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists comments_post on public.comments (post_id, id);
alter table public.comments enable row level security;

drop policy if exists "comments: 볼 수 있는 글의 댓글만 읽기" on public.comments;
create policy "comments: 볼 수 있는 글의 댓글만 읽기" on public.comments for select
  using (public.can_see_post(post_id));

drop policy if exists "comments: 볼 수 있는 글에 본인 이름으로 쓰기" on public.comments;
create policy "comments: 볼 수 있는 글에 본인 이름으로 쓰기" on public.comments for insert to authenticated
  with check ((select auth.uid()) = author and public.can_see_post(post_id));

drop policy if exists "comments: 본인 또는 관리자 지우기" on public.comments;
create policy "comments: 본인 또는 관리자 지우기" on public.comments for delete to authenticated
  using ((select auth.uid()) = author or public.is_admin());

grant select on public.posts, public.comments to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;
grant insert, delete on public.comments to authenticated;
grant usage, select on sequence public.posts_id_seq to authenticated;
grant usage, select on sequence public.comments_id_seq to authenticated;

-- 목록: 글쓴이 닉네임과 댓글 수를 붙여서 준다. RLS 때문에 볼 수 없는 글은 애초에 빠진다.
create or replace function public.board_list(kind_in text default null, lim int default 30, off int default 0)
returns table (id bigint, author uuid, nickname text, kind text, title text,
               locked boolean, notice boolean, comments int, created_at timestamptz, updated_at timestamptz)
language sql stable set search_path = public as $$
  select p.id, p.author, pr.nickname, p.kind, p.title, p.locked, p.notice,
         (select count(*) from public.comments c where c.post_id = p.id)::int,
         p.created_at, p.updated_at
  from public.posts p join public.profiles pr on pr.id = p.author
  where kind_in is null or p.kind = kind_in
  order by p.notice desc, p.id desc
  limit lim offset off;
$$;
grant execute on function public.board_list(text, int, int) to anon, authenticated;

create or replace function public.board_count(kind_in text default null) returns int
language sql stable set search_path = public as $$
  select count(*)::int from public.posts p where kind_in is null or p.kind = kind_in;
$$;
grant execute on function public.board_count(text) to anon, authenticated;
