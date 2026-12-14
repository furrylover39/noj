-- NOJ 온라인 버전 DB 구조. Supabase 대시보드 → SQL Editor에 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 안전하게(if not exists / or replace) 썼다.
--
-- 표
--   profiles      사용자 닉네임 (누구나 읽기, 본인만 쓰기)
--   admins        관리자 목록 (본인 여부만 읽기, 쓰기는 SQL Editor에서만)
--   problems      문제 공개 정보(정답·해설 제외). 누구나 읽기, 관리자만 쓰기
--   problem_keys  정답·해설. 관리자만 읽고 쓰기 (일반 사용자는 볼 수 없음)
--   submissions   제출 기록. 본인 것만 읽기. 쓰기는 서버 채점 함수(grade)만
-- 함수
--   is_admin(), ranking(), problem_stats(), get_solution(pid)

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nickname text not null unique check (char_length(nickname) between 2 and 20),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profiles: 누구나 읽기" on public.profiles;
create policy "profiles: 누구나 읽기" on public.profiles for select using (true);
drop policy if exists "profiles: 본인 만들기" on public.profiles;
create policy "profiles: 본인 만들기" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "profiles: 본인 고치기" on public.profiles;
create policy "profiles: 본인 고치기" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "admins: 본인 여부만 읽기" on public.admins;
create policy "admins: 본인 여부만 읽기" on public.admins for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create table if not exists public.problems (
  id bigint primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.problems enable row level security;
drop policy if exists "problems: 누구나 읽기" on public.problems;
create policy "problems: 누구나 읽기" on public.problems for select using (true);
drop policy if exists "problems: 관리자 쓰기" on public.problems;
create policy "problems: 관리자 쓰기" on public.problems for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.problem_keys (
  problem_id bigint primary key references public.problems on delete cascade,
  answers jsonb not null,            -- 한 칸: ["답", …]  소문항: [["(가) 답", …], ["(나) 답", …]]
  solution text not null default ''
);
alter table public.problem_keys enable row level security;
drop policy if exists "keys: 관리자만" on public.problem_keys;
create policy "keys: 관리자만" on public.problem_keys for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.submissions (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  problem_id bigint not null references public.problems on delete cascade,
  answer jsonb not null,
  verdict text not null check (verdict in ('AC', 'WA', 'SIGFIG', 'FORMAT')),
  parts jsonb,
  created_at timestamptz not null default now()
);
create index if not exists submissions_user_problem on public.submissions (user_id, problem_id);
create index if not exists submissions_problem on public.submissions (problem_id);
alter table public.submissions enable row level security;
drop policy if exists "submissions: 본인 것 읽기" on public.submissions;
create policy "submissions: 본인 것 읽기" on public.submissions for select to authenticated using ((select auth.uid()) = user_id or public.is_admin());
-- insert/update/delete 정책 없음: 서버 채점 함수(service role)만 쓴다. 사용자가 '맞았습니다'를 꾸며 넣을 수 없다.

-- 랭킹: 처음 맞힌 문제의 티어 XP 합
create or replace function public.ranking(lim int default 100)
returns table (user_id uuid, nickname text, xp int, solved int)
language sql stable security definer set search_path = public as $$
  with s as (select distinct user_id, problem_id from public.submissions where verdict = 'AC')
  select p.id, p.nickname,
    coalesce(sum(case (pr.data->>'difficulty')::int when 1 then 10 when 2 then 20 when 3 then 40 when 4 then 70 when 5 then 120 when 6 then 200 else 0 end), 0)::int as xp,
    count(pr.id)::int as solved
  from public.profiles p
  left join s on s.user_id = p.id
  left join public.problems pr on pr.id = s.problem_id
  group by p.id, p.nickname, p.created_at
  order by xp desc, solved desc, p.created_at
  limit lim;
$$;

-- 문제별 제출·정답 수 (누가 냈는지는 드러내지 않음)
create or replace function public.problem_stats()
returns table (problem_id bigint, total int, ac int, solvers int)
language sql stable security definer set search_path = public as $$
  select problem_id, count(*)::int, count(*) filter (where verdict = 'AC')::int,
    count(distinct user_id) filter (where verdict = 'AC')::int
  from public.submissions group by problem_id;
$$;

-- 해설: 그 문제를 맞힌 사람(또는 관리자)에게만
create or replace function public.get_solution(pid bigint) returns text
language sql stable security definer set search_path = public as $$
  select k.solution from public.problem_keys k
  where k.problem_id = pid
    and (public.is_admin() or exists (select 1 from public.submissions s where s.problem_id = pid and s.user_id = auth.uid() and s.verdict = 'AC'));
$$;

grant execute on function public.ranking(int), public.problem_stats(), public.get_solution(bigint), public.is_admin() to anon, authenticated;

-- 표 권한 (새 Supabase 프로젝트는 public 표에 자동 권한을 주지 않으므로 명시). 실제 행 단위 제한은 위의 RLS 규칙이 맡는다.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.profiles, public.problems to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select on public.admins to authenticated;
grant insert, update, delete on public.problems to authenticated;
grant select, insert, update, delete on public.problem_keys to authenticated;
grant select on public.submissions to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 마이페이지: 한 사용자의 문제별 풀이 요약(처음 맞힌 시각·제출 수). 답안 내용은 드러내지 않는다
create or replace function public.user_solved(uid uuid)
returns table (problem_id bigint, first_ac timestamptz, tries int, acs int)
language sql stable security definer set search_path = public as $$
  select problem_id, min(created_at) filter (where verdict = 'AC'), count(*)::int, count(*) filter (where verdict = 'AC')::int
  from public.submissions where user_id = uid group by problem_id;
$$;
grant execute on function public.user_solved(uuid) to anon, authenticated;

-- 관리자는 자기 계정으로 예전(로컬 버전) 풀이 기록을 가져올 수 있다
drop policy if exists "submissions: 관리자 본인 기록 가져오기" on public.submissions;
create policy "submissions: 관리자 본인 기록 가져오기" on public.submissions for insert to authenticated with check ((select auth.uid()) = user_id and public.is_admin());
grant insert on public.submissions to authenticated;
grant usage, select on sequence public.submissions_id_seq to authenticated;

-- 관리자 표시용: 누가 관리자인지(사용자 id만) 누구나 볼 수 있다
create or replace function public.admin_ids() returns setof uuid
language sql stable security definer set search_path = public as $$ select user_id from public.admins; $$;
grant execute on function public.admin_ids() to anon, authenticated;
