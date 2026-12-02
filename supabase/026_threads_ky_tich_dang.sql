-- 026 (02/12/2026): bài Threads Kỳ Tích team đăng tay (hiện là An), dán link để đếm vào báo seeding (Thiện duyệt).
-- Khác kho EPIX (threads_kho_dang của Châu): bài Kỳ Tích không nằm trong kho, chỉ cần link. Chưa có chỉ tiêu.
-- Link chuẩn: https://www.threads.com/@nick/post/MÃ hoặc https://www.threads.com/share/MÃ; 1 link chỉ ghi 1 lần.
-- Chạy lại an toàn. Hoàn tác: drop table public.threads_kt_dang;

create table if not exists public.threads_kt_dang (
  id        uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  luc       timestamptz not null default now(),
  link      text not null unique
            check (link ~ '^https://www\.threads\.com/(@[A-Za-z0-9._]{1,40}/post|share)/[A-Za-z0-9_-]{5,40}$')
);
create index if not exists threads_kt_dang_luc_idx on public.threads_kt_dang (luc);

alter table public.threads_kt_dang enable row level security;
alter table public.threads_kt_dang force row level security;
revoke all on public.threads_kt_dang from anon, public;
grant select, insert, delete on public.threads_kt_dang to authenticated;

drop policy if exists threads_kt_dang_read on public.threads_kt_dang;
create policy threads_kt_dang_read on public.threads_kt_dang for select to authenticated
  using ((select public.is_member()));
drop policy if exists threads_kt_dang_ins on public.threads_kt_dang;
create policy threads_kt_dang_ins on public.threads_kt_dang for insert to authenticated
  with check (member_id = (select public.my_member_id()) or (select public.is_admin()));
drop policy if exists threads_kt_dang_del on public.threads_kt_dang;
create policy threads_kt_dang_del on public.threads_kt_dang for delete to authenticated
  using (member_id = (select public.my_member_id()) or (select public.is_admin()));

select 'ok' as ket_qua;
