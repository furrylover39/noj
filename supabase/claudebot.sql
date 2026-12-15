-- claudebot: 모든 문제를 푼 것으로 표시되는 계정.
-- Supabase 대시보드 → SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전하다.
--
--  1) claudebot 계정(로그인은 못 하는 표시용 계정)과 닉네임을 만든다
--  2) 지금 있는 모든 문제에 'AC' 제출 기록을 하나씩 넣는다
--  3) 앞으로 문제가 새로 올라오면 자동으로 따라붙게 방아쇠(트리거)를 건다
--
-- 되돌리려면 맨 아래 '지우기' 주석을 참고한다.

-- 1) 계정 ───────────────────────────────────────────────────────────────
do $$
declare uid uuid;
begin
  select p.id into uid from public.profiles p where p.nickname = 'claudebot';
  if uid is null then select u.id into uid from auth.users u where u.email = 'claudebot@noj.local'; end if;
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change, email_change_token_new)
    values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      'claudebot@noj.local', '', now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{"bot":true}'::jsonb,
      '', '', '', '');
  end if;
  insert into public.profiles (id, nickname) values (uid, 'claudebot')
    on conflict (id) do update set nickname = 'claudebot';
end $$;

-- 2) 모든 문제를 푼 것으로 ────────────────────────────────────────────────
-- 아직 'AC' 기록이 없는 문제에만 넣는다. 새 문제를 올린 뒤 다시 실행하면 그만큼만 채운다.
create or replace function public.claudebot_sync() returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid; n int;
begin
  select p.id into uid from public.profiles p where p.nickname = 'claudebot';
  if uid is null then raise exception 'claudebot 계정이 없습니다. 이 파일 맨 위 블록을 먼저 실행하세요.'; end if;
  insert into public.submissions (user_id, problem_id, answer, verdict, created_at)
  select uid, pr.id, to_jsonb('claudebot'::text), 'AC', now()
  from public.problems pr
  where not exists (
    select 1 from public.submissions s
    where s.user_id = uid and s.problem_id = pr.id and s.verdict = 'AC');
  get diagnostics n = row_count;
  return n;
end $$;

select public.claudebot_sync() as "새로 푼 것으로 표시한 문제 수";

-- 3) 새 문제가 올라오면 자동으로 ──────────────────────────────────────────
create or replace function public.claudebot_new_problem() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select p.id into uid from public.profiles p where p.nickname = 'claudebot';
  if uid is not null then
    insert into public.submissions (user_id, problem_id, answer, verdict)
    values (uid, new.id, to_jsonb('claudebot'::text), 'AC');
  end if;
  return new;
end $$;

drop trigger if exists problems_claudebot on public.problems;
create trigger problems_claudebot after insert on public.problems
  for each row execute function public.claudebot_new_problem();

-- 확인
select pr.nickname, count(*) as "푼 문제",
       (select count(*) from public.problems) as "전체 문제"
from public.submissions s join public.profiles pr on pr.id = s.user_id
where pr.nickname = 'claudebot' and s.verdict = 'AC'
group by pr.nickname;

-- 지우기(되돌리기)
--   drop trigger if exists problems_claudebot on public.problems;
--   delete from auth.users where email = 'claudebot@noj.local';   -- profiles·submissions도 함께 지워진다
