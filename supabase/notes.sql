-- 메모장(비고) 테이블. 기존 diaries 테이블은 건드리지 않습니다.
-- Supabase → SQL Editor에 붙여넣고 한 번만 실행하세요.
-- 아래 UUID는 schema.sql에 넣은 본인 UID와 같아야 합니다 (두 곳).
begin;
create table public.notes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null default '' check (length(title) <= 100),
 body text not null check (length(trim(body)) between 1 and 5000),
 pinned boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
create index notes_user_idx on public.notes(user_id, pinned desc, updated_at desc);
alter table public.notes enable row level security;
revoke all on public.notes from anon, authenticated;
grant select,insert,update,delete on public.notes to authenticated;
create policy owner_only on public.notes for all to authenticated
 using ((select auth.uid())=user_id and user_id='fd383dec-3792-4525-84a7-005828af625c'::uuid)
 with check ((select auth.uid())=user_id and user_id='fd383dec-3792-4525-84a7-005828af625c'::uuid);
create trigger notes_updated_at before update on public.notes for each row execute function public.set_diary_updated_at();
commit;
