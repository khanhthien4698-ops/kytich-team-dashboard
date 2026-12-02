-- 027 (02/12/2026): kho bài Threads có 2 kênh: 'epix' (Châu, như cũ) và 'kytich' (An đăng tay, Thiện duyệt).
-- Bài cũ đều là EPIX nên mặc định 'epix'. Bảng đã đăng (threads_kho_dang) giữ nguyên, nối qua mã bài.
-- Mã bài Kỳ Tích nên bắt đầu bằng KT- để không trùng mã EPIX. Chạy lại an toàn.
-- Hoàn tác: alter table public.threads_kho_bai drop column kenh;

alter table public.threads_kho_bai add column if not exists kenh text not null default 'epix';
do $$ begin
  alter table public.threads_kho_bai add constraint threads_kho_bai_kenh check (kenh in ('epix', 'kytich'));
exception when duplicate_object then null; end $$;
create index if not exists threads_kho_bai_kenh_idx on public.threads_kho_bai (kenh);

select kenh, count(*) from public.threads_kho_bai group by kenh;
