-- 035 (31/12/2026): cho tài khoản bot của dashboard dùng các cổng nạp của Muse, để lịch chạy trên Claude ghi thay Muse.
-- Chỉ thay thân hàm kiểm mã muse_kiem_ma (SQL 010): đăng nhập bằng tài khoản role 'bot' thì qua, không cần mã x-muse-key.
-- Người khác (nhân viên, khách, Muse) vẫn phải có mã như cũ. Không đụng bảng, dữ liệu, mã đang dùng.
-- Hoàn tác: chạy lại hàm muse_kiem_ma trong SQL 010.
create or replace function public.muse_kiem_ma(p_key text, p_fn text) returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
declare k text; h text; kid uuid;
begin
  if public.is_bot() then return; end if;
  k := coalesce(nullif(p_key, ''), nullif(current_setting('request.headers', true)::json ->> 'x-muse-key', ''));
  if k is null then raise exception 'Thiếu mã kết nối: gửi header x-muse-key (hoặc trường p_key)'; end if;
  h := encode(extensions.digest(k, 'sha256'), 'hex');
  select id into kid from public.muse_keys where key_hash = h and revoked_at is null;
  if kid is null then
    insert into public.muse_calls (fn, ok, note) values (p_fn, false, 'sai mã');
    raise exception 'Mã kết nối sai hoặc đã bị thu hồi';
  end if;
  if (select count(*) from public.muse_calls where at > now() - interval '1 hour') >= 200 then
    raise exception 'Quá 200 lần gọi trong 1 giờ, thử lại sau';
  end if;
  update public.muse_keys set last_used_at = now() where id = kid;
end $$;
revoke all on function public.muse_kiem_ma(text, text) from public, anon, authenticated;
select 'ok' as ket_qua;
