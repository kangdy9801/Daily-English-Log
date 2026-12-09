-- ============================================================
-- My English Diary — 데이터베이스 설정 (이 파일 하나만 실행하면 됩니다)
-- Supabase → SQL Editor에 전체를 붙여넣고 Run.
--
-- * 처음 설치할 때도, 이미 쓰고 있을 때도 그대로 실행하면 됩니다.
-- * 여러 번 실행해도 안전합니다. 이미 있는 일기·메모·체크는 지워지지 않고,
--   빠진 테이블이나 칸만 새로 만들어집니다.
-- * 본인 UID는 아래 diary_owner() 한 곳에만 있습니다.
--   (Authentication → Users에서 본인 계정의 UID를 복사해 바꾸세요)
-- ============================================================
begin;

-- 0. 이 앱을 쓸 수 있는 단 한 사람 (본인 UID)
create or replace function public.diary_owner() returns uuid
language sql immutable set search_path = '' as
$$ select 'fd383dec-3792-4525-84a7-005828af625c'::uuid $$;

-- 수정할 때마다 updated_at을 지금 시각으로 바꿔 주는 함수
create or replace function public.set_diary_updated_at() returns trigger
language plpgsql set search_path = '' as
$$ begin new.updated_at = clock_timestamp(); return new; end; $$;


-- 1. 일기장 -------------------------------------------------
create table if not exists public.diaries (
 user_id uuid not null references auth.users(id) on delete cascade,
 diary_date date not null,
 memo text not null default '' check (length(memo) <= 20000),
 original text not null default '' check (length(original) <= 6000),
 sentences jsonb not null default '[]'::jsonb
   check (jsonb_typeof(sentences) = 'array' and jsonb_array_length(sentences) <= 100),
 updated_at timestamptz not null default clock_timestamp(),
 primary key (user_id, diary_date)
);
alter table public.diaries enable row level security;
revoke all on public.diaries from anon, authenticated;
grant select, insert, update, delete on public.diaries to authenticated;
drop policy if exists owner_only on public.diaries;
create policy owner_only on public.diaries for all to authenticated
 using      ((select auth.uid()) = user_id and user_id = public.diary_owner())
 with check ((select auth.uid()) = user_id and user_id = public.diary_owner());
drop trigger if exists diary_updated_at on public.diaries;
create trigger diary_updated_at before update on public.diaries
 for each row execute function public.set_diary_updated_at();


-- 2. 메모장 (제목 포함) -------------------------------------
create table if not exists public.notes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null default '' check (length(title) <= 100),
 body text not null check (length(trim(body)) between 1 and 5000),
 pinned boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
-- 예전에 제목 없이 만든 메모장이면 제목 칸만 추가 (기존 메모는 그대로)
alter table public.notes add column if not exists title text not null default ''
 check (length(title) <= 100);
create index if not exists notes_user_idx on public.notes (user_id, pinned desc, updated_at desc);
alter table public.notes enable row level security;
revoke all on public.notes from anon, authenticated;
grant select, insert, update, delete on public.notes to authenticated;
drop policy if exists owner_only on public.notes;
create policy owner_only on public.notes for all to authenticated
 using      ((select auth.uid()) = user_id and user_id = public.diary_owner())
 with check ((select auth.uid()) = user_id and user_id = public.diary_owner());
drop trigger if exists notes_updated_at on public.notes;
create trigger notes_updated_at before update on public.notes
 for each row execute function public.set_diary_updated_at();


-- 3. 문법·단어 "외웠어요" 체크 (모든 기기에서 똑같이) ---------
create table if not exists public.study_known (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check (kind in ('g', 'v')),   -- g = 핵심 문법·표현, v = 단어·표현
 item_key text not null check (length(item_key) between 1 and 500),
 created_at timestamptz not null default clock_timestamp(),
 primary key (user_id, kind, item_key)
);
alter table public.study_known enable row level security;
revoke all on public.study_known from anon, authenticated;
grant select, insert, delete on public.study_known to authenticated;
drop policy if exists owner_only on public.study_known;
create policy owner_only on public.study_known for all to authenticated
 using      ((select auth.uid()) = user_id and user_id = public.diary_owner())
 with check ((select auth.uid()) = user_id and user_id = public.diary_owner());

commit;

-- 앱이 새 테이블·칸을 바로 알아보게 새로고침
notify pgrst, 'reload schema';
