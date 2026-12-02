-- 025 (02/12/2026): CHỈ chạy khi Thiện duyệt "bỏ" bài cần trả lời đang mở của group Key Aptis miễn phí.
-- Sao lưu trước vào bak_seed_targets_key_0212 (bật RLS, không ai đọc qua API), rồi chuyển các bài đó sang 'skipped'.
-- Bài đang mở = status new/taken. Bài đã seeding (commented) giữ nguyên.
-- Hoàn tác: update public.seed_targets t set status = b.status
--             from public.bak_seed_targets_key_0212 b where t.id = b.id;

create table if not exists public.bak_seed_targets_key_0212 as
  select * from public.seed_targets
  where group_name = 'Key Aptis miễn phí - update liên tục' and status in ('new', 'taken');
alter table public.bak_seed_targets_key_0212 enable row level security;

update public.seed_targets t set status = 'skipped'
from public.bak_seed_targets_key_0212 b
where t.id = b.id and t.status in ('new', 'taken');

select (select count(*) from public.bak_seed_targets_key_0212) as da_sao_luu,
       (select count(*) from public.seed_targets
         where group_name = 'Key Aptis miễn phí - update liên tục' and status in ('new', 'taken')) as con_mo;
