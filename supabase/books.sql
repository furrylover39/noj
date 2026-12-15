-- NOJ 문제집. Supabase 대시보드 → SQL Editor에 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 안전하다.
--
--   books      문제집(문제 번호 목록·보너스 XP·배지). 누구나 읽기, 관리자만 쓰기
--   ranking()  문제집을 다 푼 사람에게 보너스 XP를 더해 순위를 매긴다

create table if not exists public.books (
  id bigserial primary key,
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '',
  problem_ids bigint[] not null default '{}',
  bonus_xp int not null default 100 check (bonus_xp between 0 and 100000),
  badge text not null default '🏅' check (char_length(badge) <= 8),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.books enable row level security;

drop policy if exists "books: 누구나 읽기" on public.books;
create policy "books: 누구나 읽기" on public.books for select using (true);

drop policy if exists "books: 관리자 쓰기" on public.books;
create policy "books: 관리자 쓰기" on public.books for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;

drop trigger if exists books_touch on public.books;
create trigger books_touch before update on public.books
  for each row execute function public.touch_updated_at();

grant select on public.books to anon, authenticated;
grant insert, update, delete on public.books to authenticated;
grant usage, select on sequence public.books_id_seq to authenticated;

-- 한 사람이 다 푼 문제집의 보너스 XP 합
create or replace function public.book_bonus(uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(b.bonus_xp), 0)::int
  from public.books b
  where array_length(b.problem_ids, 1) > 0
    and not exists (
      select 1 from unnest(b.problem_ids) as pid
      where not exists (
        select 1 from public.submissions s
        where s.user_id = uid and s.problem_id = pid and s.verdict = 'AC'));
$$;
grant execute on function public.book_bonus(uuid) to anon, authenticated;

-- 랭킹: 문제 XP + 다 푼 문제집의 보너스 XP
create or replace function public.ranking(lim int default 100)
returns table (user_id uuid, nickname text, xp int, solved int)
language sql stable security definer set search_path = public as $$
  with s as (select distinct user_id, problem_id from public.submissions where verdict = 'AC'),
  base as (
    select p.id, p.nickname, p.created_at,
      coalesce(sum(case (pr.data->>'difficulty')::int when 1 then 10 when 2 then 20 when 3 then 40 when 4 then 70 when 5 then 120 when 6 then 200 else 0 end), 0)::int as pxp,
      count(pr.id)::int as solved
    from public.profiles p
    left join s on s.user_id = p.id
    left join public.problems pr on pr.id = s.problem_id
    group by p.id, p.nickname, p.created_at)
  select b.id, b.nickname, (b.pxp + public.book_bonus(b.id))::int as xp, b.solved
  from base b
  order by xp desc, solved desc, b.created_at
  limit lim;
$$;
grant execute on function public.ranking(int) to anon, authenticated;
