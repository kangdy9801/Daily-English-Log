-- 메모장에 "제목" 칸을 추가합니다. 기존 메모는 그대로 남고 제목만 비어 있게 됩니다.
-- Supabase → SQL Editor에 붙여넣고 한 번만 실행하세요. (여러 번 실행해도 안전합니다)
alter table public.notes add column if not exists title text not null default ''
 check (length(title) <= 100);
notify pgrst, 'reload schema';
