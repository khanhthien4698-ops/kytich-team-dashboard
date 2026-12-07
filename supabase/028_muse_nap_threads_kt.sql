-- 028 (07/12/2026): Muse tự nạp bài Threads Kỳ Tích (An đăng tay) vào kho dashboard, có bước kiểm giọng An.
-- Thiện đồng ý qua phiên 21 (Threads Kỳ Tích). Luật kiểm chép từ An dang tay/_cong-cu/nhan-bai-muse-an.py (CAM_CHU, CONG_KHAI).
--   threads_kho_bai : thêm cột nguon (link bài Threads gốc), tac_gia_goc, anh_bl (ảnh bình luận đầu).
--                     Một bài nguồn chỉ được nạp 1 lần vào kho kytich.
--   threads_kt_anh  : danh sách ảnh Kỳ Tích được phép (bot tải ảnh mt- chính, máy tính lên bucket threads-kho tên kt-<file>).
--   muse_nap_bai_threads_kt(items, p_key) : Muse gọi bằng anon key + mã Muse như 3 việc SQL 010. Tối đa 25 bài/lần.
--     Bài đạt ghi vào threads_kho_bai kenh 'kytich', mã KT-YYYYMMDD-NN (upsert theo mã, không đụng threads_kho_dang
--     nên "đã đăng" của An không mất, không đụng bài kenh epix). Bài sai không ghi, trả lý do.
--   threads_kt_nap(items) : phần làm việc thật, không ai gọi trực tiếp được (để thử trong SQL Editor rồi rollback).
-- Chạy lại nhiều lần vẫn an toàn. Không xoá dữ liệu. Hoàn tác ở cuối file.

-- ---------------------------------------------------------------------
-- Cột mới của kho
-- ---------------------------------------------------------------------
alter table public.threads_kho_bai add column if not exists nguon text;
alter table public.threads_kho_bai add column if not exists tac_gia_goc text;
alter table public.threads_kho_bai add column if not exists anh_bl text;
do $$ begin
  alter table public.threads_kho_bai add constraint threads_kho_bai_nguon_dang
    check (nguon is null or nguon ~ '^https://www\.threads\.com/@[^/\s]{1,60}/post/[A-Za-z0-9_-]{3,60}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.threads_kho_bai add constraint threads_kho_bai_anh_bl_dang
    check (anh_bl is null or anh_bl ~ '^[A-Za-z0-9_-]{3,60}\.(png|jpg|jpeg|webp)$');
exception when duplicate_object then null; end $$;
create unique index if not exists threads_kho_bai_kt_nguon
  on public.threads_kho_bai ((substring(nguon from '/post/([A-Za-z0-9_-]+)$')))
  where kenh = 'kytich' and nguon is not null;

-- ---------------------------------------------------------------------
-- Ảnh Kỳ Tích được phép dùng
-- ---------------------------------------------------------------------
create table if not exists public.threads_kt_anh (
  goc    text primary key check (goc ~ '^mt-[A-Za-z0-9_-]{1,54}\.(jpg|jpeg)$'),  -- tên trong kho-anh.csv
  ten    text not null unique check (ten = 'kt-' || goc),                         -- tên trong bucket threads-kho
  tai_luc timestamptz not null default now()
);
alter table public.threads_kt_anh enable row level security;
alter table public.threads_kt_anh force row level security;
revoke all on public.threads_kt_anh from anon, public;
grant select, insert, update on public.threads_kt_anh to authenticated;
drop policy if exists threads_kt_anh_read on public.threads_kt_anh;
create policy threads_kt_anh_read on public.threads_kt_anh for select to authenticated using ((select public.is_member()));
drop policy if exists threads_kt_anh_ins on public.threads_kt_anh;
create policy threads_kt_anh_ins on public.threads_kt_anh for insert to authenticated
  with check ((select public.is_bot()) or (select public.is_admin()));
drop policy if exists threads_kt_anh_upd on public.threads_kt_anh;
create policy threads_kt_anh_upd on public.threads_kt_anh for update to authenticated
  using ((select public.is_bot()) or (select public.is_admin())) with check ((select public.is_bot()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- Luật cứng trên chữ (CAM_CHU của nhan-bai-muse-an.py; \b của Python viết là \y)
-- ---------------------------------------------------------------------
create or replace function public.threads_kt_kiem_chu(p_ten text, p_chu text) returns text[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg(p_ten || ': ' || l.nhan order by l.i), '{}')
  from (values
    (1,  'https?://|www\.|\.vn\y|\.com\y|\.app\y|aptiskytich|\(\.\)', 'có tên miền hoặc link'),
    (2,  '—|–', 'có gạch dài'),
    (3,  'đề\s+thật|\yleak\y|lộ\s+đề|y\s*chang|cam\s+kết|bao\s+đậu|chắc\s+chắn\s+đậu|bao\s+điểm', 'từ cấm'),
    (4,  '(?<!đánh )(?<!đánh-)\ygiá\y(?!\s*trị)', 'nhắc giá'),
    (5,  '\d[\d.,]*\s*(?:đ|đồng|k|tr|triệu|nghìn|ngàn|vnđ)\y', 'có số tiền'),
    (6,  '\d+\s*(?:đề|lượt|bộ)\s*(?:free|miễn phí)|(?:free|miễn phí)\s*\d+\s*(?:đề|lượt)|\y3\s+(?:đề|lượt)\y|mỗi\s+part\s+3', 'nêu số lượng đề hoặc lượt free'),
    (7,  '\y(?:đề|test)\s*(?:số\s*)?\d+\y', 'ghi số đề cụ thể'),
    (8,  '(?<!\w)#\w+', 'có hashtag'),
    (9,  '(?:marathon|key\s+dự\s+đoán|học\s+key|thần\s+tốc).{0,40}(?:free|miễn\s+phí)', 'viết tính năng chỉ có ở Pro là miễn phí'),
    (10, '\y(?:mình|t|tui|tôi|tớ|em)\s+(?:đang|vừa|mới|sắp)\s+(?:ôn|thi|học|luyện)', 'đóng vai người đang ôn hoặc đang thi'),
    (11, '(?:tìm\s+được|mò\s+ra|phát\s+hiện\s+ra|khám\s+phá\s+ra)\s+(?:con\s+|cái\s+)?(?:web|app|trang)', 'đóng vai người tình cờ tìm ra web'),
    (12, '(?:bạn|đứa\s+bạn|bạn\s+bè|người\s+quen)\s+(?:mình\s+|t\s+|tui\s+)?giới\s+thiệu', 'kể bạn bè giới thiệu web'),
    (13, '\y(?:mình|t|tui|tôi|tớ)\s+(?:mất\s+gốc|đậu|đỗ|thi\s+xong|thi\s+(?!thử)|được\s+\d)', 'kể chuyện thi hoặc điểm của bản thân')
  ) as l(i, mau, nhan)
  where coalesce(p_chu, '') ~* l.mau
$$;

-- ---------------------------------------------------------------------
-- Phần làm việc: kiểm từng bài, ghi bài đạt
-- items: [{ ngay, so, nguon, tac_gia_goc?, goc, loai, chu, binh_luan_dau?, anh?, anh_bl? }]
-- ---------------------------------------------------------------------
create or replace function public.threads_kt_nap(items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  it jsonb; i int := 0; e text[]; k text;
  v_ngay date; v_so int; v_ma text; v_nguon text; v_code text; v_goc text; v_loai text;
  v_chu text; v_bl text; v_anh text; v_anh_bl text; v_tg text; v_ds text[];
  dat jsonb := '[]'::jsonb; loi jsonb := '[]'::jsonb;
  cac_ma text[] := '{}'; dung jsonb := '{}'::jsonb; nguon_lo jsonb := '{}'::jsonb; a text; n int;
  KHOA constant text[] := array['ngay', 'so', 'nguon', 'tac_gia_goc', 'goc', 'loai', 'chu', 'binh_luan_dau', 'anh', 'anh_bl'];
begin
  if jsonb_typeof(items) <> 'array' then raise exception 'items phải là mảng'; end if;
  if jsonb_array_length(items) = 0 then raise exception 'items rỗng'; end if;
  if jsonb_array_length(items) > 25 then raise exception 'Tối đa 25 bài mỗi lần gọi'; end if;

  -- mã của cả lô, để lúc đếm ảnh/ nguồn không tính bản cũ của chính các bài đang nạp lại
  for it in select * from jsonb_array_elements(items) loop
    if jsonb_typeof(it) = 'object' and coalesce(it ->> 'ngay', '') ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(it ->> 'so', '') ~ '^\d{1,2}$' then
      cac_ma := cac_ma || ('KT-' || replace(it ->> 'ngay', '-', '') || '-' || lpad((it ->> 'so')::int::text, 2, '0'));
    end if;
  end loop;

  for it in select * from jsonb_array_elements(items) loop
    i := i + 1; e := '{}'; v_ngay := null; v_so := null; v_ma := null;
    if jsonb_typeof(it) <> 'object' then
      loi := loi || jsonb_build_object('muc', i, 'loi', jsonb_build_array('mỗi bài phải là một object')); continue;
    end if;
    for k in select jsonb_object_keys(it) loop
      if not k = any(KHOA) then e := e || format('trường "%s" không nhận (không có bình luận chéo, chỉ các trường trong hướng dẫn)', k); end if;
    end loop;

    -- ngày, số, mã
    begin
      if coalesce(it ->> 'ngay', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'x'; end if;
      v_ngay := (it ->> 'ngay')::date;
    exception when others then e := e || 'ngay phải dạng YYYY-MM-DD'::text; end;
    if coalesce(it ->> 'so', '') ~ '^\d{1,2}$' and (it ->> 'so')::int between 1 and 99 then v_so := (it ->> 'so')::int;
    else e := e || 'so phải từ 01 đến 99'::text; end if;
    if v_ngay is not null and v_so is not null then v_ma := 'KT-' || to_char(v_ngay, 'YYYYMMDD') || '-' || lpad(v_so::text, 2, '0'); end if;

    -- nguồn
    v_nguon := btrim(coalesce(it ->> 'nguon', ''));
    v_code := substring(v_nguon from '^https://(?:www\.)?threads\.(?:com|net)/@[^/\s?#]{1,60}/post/([A-Za-z0-9_-]{3,60})');
    if v_code is null then e := e || 'nguon: không phải link bài Threads (https://www.threads.com/@nick/post/MÃ)'::text;
    else v_nguon := 'https://www.threads.com/@' || substring(v_nguon from '/@([^/\s?#]{1,60})/post/') || '/post/' || v_code; end if;
    v_tg := nullif(left(btrim(coalesce(it ->> 'tac_gia_goc', '')), 100), '');

    -- góc, loại
    v_goc := btrim(coalesce(it ->> 'goc', ''));
    if v_goc not in ('meo', 'hoi-dap', 'chuan-dau-ra', 'de-key', 'gioi-thieu') then
      e := e || format('góc "%s" không hợp lệ (chỉ meo, hoi-dap, chuan-dau-ra, de-key, gioi-thieu)', v_goc); end if;
    v_loai := btrim(coalesce(it ->> 'loai', ''));
    if v_loai not in ('hoi', 'danh-sach', 'gioi-thieu', 'khac') then
      e := e || format('loai "%s" không hợp lệ (chỉ hoi, danh-sach, gioi-thieu, khac)', v_loai); end if;

    -- chữ bài, bình luận đầu
    v_chu := btrim(coalesce(it ->> 'chu', ''), E' \n\r\t');
    v_bl := btrim(coalesce(it ->> 'binh_luan_dau', ''), E' \n\r\t');
    if upper(v_bl) = 'KHONG' then v_bl := ''; end if;
    if v_chu = '' then e := e || 'bài trống'::text; end if;
    if length(v_chu) > 480 then e := e || format('bài dài %s ký tự (tối đa 480)', length(v_chu)); end if;
    e := e || public.threads_kt_kiem_chu('bài', v_chu);
    if v_loai = 'hoi' then
      if v_bl <> '' then e := e || 'bài loai hoi không có bình luận đầu'::text; end if;
    elsif v_bl = '' then e := e || 'thiếu bình luận đầu'::text;
    else
      if length(v_bl) > 480 then e := e || format('bình luận đầu dài %s ký tự (tối đa 480)', length(v_bl)); end if;
      e := e || public.threads_kt_kiem_chu('bình luận đầu', v_bl);
    end if;

    -- ảnh: tên gốc mt-... trong danh sách đã tải, tối đa 2 lần mỗi ngày (tính cả ảnh bình luận)
    v_anh := nullif(btrim(coalesce(it ->> 'anh', '')), ''); v_anh_bl := nullif(btrim(coalesce(it ->> 'anh_bl', '')), '');
    if lower(coalesce(v_anh, '')) in ('khong', 'không') then v_anh := null; end if;
    if lower(coalesce(v_anh_bl, '')) in ('khong', 'không') then v_anh_bl := null; end if;
    if v_loai = 'hoi' and v_anh_bl is not null then e := e || 'bài hỏi không có ảnh bình luận'::text; end if;
    if v_anh is not null and v_anh = v_anh_bl then e := e || 'ảnh bình luận trùng ảnh của chính bài'::text; end if;
    v_ds := array_remove(array[v_anh, v_anh_bl], null);
    foreach a in array v_ds loop
      if not exists (select 1 from public.threads_kt_anh where goc = a) then
        e := e || format('ảnh %s không có trong danh sách ảnh Kỳ Tích (chỉ ảnh mt-, uu_tien chinh, máy tính đã tải lên)', a);
      elsif v_ngay is not null then
        select count(*) into n from public.threads_kho_bai b
        where b.kenh = 'kytich' and b.ngay_goi_y = v_ngay and not (b.ma = any(cac_ma)) and ('kt-' || a) in (b.anh, b.anh_bl);
        n := n + coalesce((dung ->> (v_ngay::text || '|' || a))::int, 0) + (case when array_position(v_ds, a) = 2 and v_ds[1] = a then 1 else 0 end);
        if n >= 2 then e := e || format('ảnh %s đã dùng 2 lần trong ngày %s', a, to_char(v_ngay, 'DD/MM')); end if;
      end if;
    end loop;

    -- người nói là An, làm ở Kỳ Tích: nhắc Kỳ Tích hoặc có ảnh thì phải ghi rõ
    if ((v_chu || E'\n' || v_bl) ~* 'kỳ\s*tích' or cardinality(v_ds) > 0)
       and (v_chu || E'\n' || v_bl) !~* 'làm\s+(?:việc\s+)?(?:ở|tại|cho|bên)\s+(?:Aptis\s+)?Kỳ\s*Tích' then
      e := e || 'có nhắc Kỳ Tích hoặc có ảnh nhưng chưa ghi rõ người đăng làm ở Kỳ Tích (trong bài hoặc bình luận đầu)'::text;
    end if;

    -- nguồn chưa nạp vào kho Kỳ Tích (trừ chính bài này nạp lại), không trùng trong lô
    if v_code is not null then
      if exists (select 1 from public.threads_kho_bai b where b.kenh = 'kytich' and b.nguon is not null
                 and substring(b.nguon from '/post/([A-Za-z0-9_-]+)$') = v_code and b.ma is distinct from v_ma) then
        e := e || 'bài nguồn đã được nạp vào kho Kỳ Tích'::text;
      elsif nguon_lo ? v_code then
        e := e || format('bài nguồn trùng bài %s trong lần gửi này', nguon_lo ->> v_code);
      end if;
    end if;
    if v_ma is not null and exists (select 1 from public.threads_kho_bai where ma = v_ma and kenh <> 'kytich') then
      e := e || format('mã %s đang là bài kênh khác, không ghi đè', v_ma);
    end if;

    if cardinality(e) > 0 then
      loi := loi || jsonb_build_object('muc', i, 'ngay', it ->> 'ngay', 'so', it ->> 'so', 'loi', to_jsonb(e));
      continue;
    end if;

    insert into public.threads_kho_bai as t (ma, kenh, ngay_goi_y, stt, loai, chu, binh_luan_dau, anh, anh_bl, nguon, tac_gia_goc, cap_nhat)
    values (v_ma, 'kytich', v_ngay, v_so, case when v_goc = 'gioi-thieu' then 'web' else v_goc end, v_chu, nullif(v_bl, ''),
            case when v_anh is null then null else 'kt-' || v_anh end, case when v_anh_bl is null then null else 'kt-' || v_anh_bl end,
            v_nguon, v_tg, now())
    on conflict (ma) do update set ngay_goi_y = excluded.ngay_goi_y, stt = excluded.stt, loai = excluded.loai, chu = excluded.chu,
      binh_luan_dau = excluded.binh_luan_dau, anh = excluded.anh, anh_bl = excluded.anh_bl, nguon = excluded.nguon,
      tac_gia_goc = excluded.tac_gia_goc, cap_nhat = now()
    where t.kenh = 'kytich';

    foreach a in array v_ds loop
      dung := jsonb_set(dung, array[v_ngay::text || '|' || a], to_jsonb(coalesce((dung ->> (v_ngay::text || '|' || a))::int, 0) + 1));
    end loop;
    nguon_lo := nguon_lo || jsonb_build_object(v_code, lpad(v_so::text, 2, '0'));
    dat := dat || jsonb_build_object('muc', i, 'ngay', v_ngay, 'so', lpad(v_so::text, 2, '0'), 'ma', v_ma);
  end loop;
  return jsonb_build_object('so_dat', jsonb_array_length(dat), 'so_loi', jsonb_array_length(loi), 'dat', dat, 'loi', loi);
end $$;

-- ---------------------------------------------------------------------
-- Việc Muse gọi
-- ---------------------------------------------------------------------
create or replace function public.muse_nap_bai_threads_kt(items jsonb, p_key text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r jsonb;
begin
  perform public.muse_kiem_ma(p_key, 'nap_bai_threads_kt');
  r := public.threads_kt_nap(items);
  insert into public.muse_calls (fn, ok, added, note)
  values ('nap_bai_threads_kt', true, (r ->> 'so_dat')::int, format('lỗi %s', r ->> 'so_loi'));
  return r;
end $$;

revoke all on function public.threads_kt_kiem_chu(text, text), public.threads_kt_nap(jsonb),
  public.muse_nap_bai_threads_kt(jsonb, text) from public, anon, authenticated;
grant execute on function public.muse_nap_bai_threads_kt(jsonb, text) to anon, authenticated;

select (select count(*) from public.threads_kt_anh) as so_anh,
       (select count(*) from public.threads_kho_bai where kenh = 'kytich') as bai_kytich;

-- ===================== HOÀN TÁC =====================
-- drop function if exists public.muse_nap_bai_threads_kt(jsonb, text), public.threads_kt_nap(jsonb), public.threads_kt_kiem_chu(text, text);
-- drop table if exists public.threads_kt_anh;
-- drop index if exists public.threads_kho_bai_kt_nguon;
-- alter table public.threads_kho_bai drop constraint if exists threads_kho_bai_nguon_dang, drop constraint if exists threads_kho_bai_anh_bl_dang;
-- alter table public.threads_kho_bai drop column if exists nguon, drop column if exists tac_gia_goc, drop column if exists anh_bl;
