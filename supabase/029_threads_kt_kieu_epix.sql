-- 029 (07/12/2026): việc nạp nap_bai_threads_kt (SQL 028) đổi sang kiểu EPIX mới của An (Thiện yêu cầu 07/12).
--   goc thêm nhat-ky, luyen-part. loai thêm giau-ten, moi.
--   Mỗi bài gửi kèm đúng 4 bình luận chéo (binh_luan_cheo): mỗi cái tối đa 300 ký tự, nhắc sản phẩm đúng 1 lần
--     (không tính tên tính năng AI Kỳ Tích, Bảng Kỳ Tích, Con đường Kỳ Tích) và có ít nhất 1 tính năng thật.
--   BỎ kiểm câu đóng vai người học (giọng chính từ nay) và BỎ yêu cầu ghi "làm ở Kỳ Tích" trong bài (chỉ còn ở bio).
--   Ảnh bài: nhận 1 hoặc 2 ảnh (cột mới anh2). Mỗi ảnh vẫn tối đa 2 lần/ngày, tính cả ảnh bình luận.
--   Giữ: dưới 480 ký tự, không link/tên miền/hashtag/gạch dài/giá/số tiền/số lượng free/số đề/từ cấm, Pro ghi là free,
--   ảnh mt- chinh đã tải, không trùng nguồn.
-- Chạy lại nhiều lần vẫn an toàn. Không xoá dữ liệu. Hoàn tác: chạy lại SQL 028 (hàm cũ) rồi drop 2 cột mới.

alter table public.threads_kho_bai add column if not exists anh2 text;
alter table public.threads_kho_bai add column if not exists binh_luan_cheo jsonb;
do $$ begin
  alter table public.threads_kho_bai add constraint threads_kho_bai_anh2_dang
    check (anh2 is null or anh2 ~ '^[A-Za-z0-9_-]{3,60}\.(png|jpg|jpeg|webp)$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.threads_kho_bai add constraint threads_kho_bai_cheo_dang
    check (binh_luan_cheo is null or (jsonb_typeof(binh_luan_cheo) = 'array' and jsonb_array_length(binh_luan_cheo) <= 6));
exception when duplicate_object then null; end $$;

-- Luật cứng trên chữ: như 028 nhưng bỏ 4 mẫu đóng vai người học (số 10-13 cũ)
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
    (9,  '(?:marathon|key\s+dự\s+đoán|học\s+key|thần\s+tốc).{0,40}(?:free|miễn\s+phí)', 'viết tính năng chỉ có ở Pro là miễn phí')
  ) as l(i, mau, nhan)
  where coalesce(p_chu, '') ~* l.mau
$$;

-- Một bình luận chéo: tối đa 300 ký tự, nhắc sản phẩm đúng 1 lần, có ít nhất 1 tính năng thật (THONG-TIN-KY-TICH.md)
create or replace function public.threads_kt_kiem_cheo(p_ten text, p_chu text) returns text[]
language plpgsql immutable set search_path = public as $$
declare e text[] := '{}'; n int;
begin
  if coalesce(btrim(p_chu), '') = '' then return array[p_ten || ': trống']; end if;
  if length(p_chu) > 300 then e := e || format('%s: dài %s ký tự (tối đa 300)', p_ten, length(p_chu)); end if;
  e := e || public.threads_kt_kiem_chu(p_ten, p_chu);
  n := (select count(*) from regexp_matches(p_chu, '(?<!AI )(?<!Bảng )(?<!đường )Kỳ\s*Tích', 'gi'));
  if n <> 1 then e := e || format('%s: nhắc Kỳ Tích %s lần (phải đúng 1 lần, không tính tên AI Kỳ Tích, Bảng Kỳ Tích, Con đường Kỳ Tích)', p_ten, n); end if;
  if p_chu !~* '(thi\s+thử|mô\s+phỏng|giao\s+diện\s+thi|luyện\s+(?:theo\s+)?(?:từng\s+)?part|\ypart\s*\d|AI\s+Kỳ\s*Tích|\ychấm\y|band|key\s+dự\s+đoán|thần\s+tốc|học\s+key|đề\s+mới|lộ\s+trình|con\s+đường|chặng|sổ\s+lỗi|lỗi\s+sai|từ\s+vựng|flashcard|nghe\s+chép|shadowing|nói\s+đuổi|marathon|Bảng\s+Kỳ\s*Tích|huy\s+hiệu|review\s+tích\s+đức|bảng\s+điểm|bài\s+mẫu|full\s+test|nhận\s+xét|từng\s+part|grammar|vocab|lời\s+giải|\yscript|kiểm\s+tra\s+mic|\ybeep|đúng\s+format|dùng\s+thử|học\s+từ|chủ\s+đề|chấm\s+điểm)' then
    e := e || format('%s: chưa nhắc tính năng thật nào của web', p_ten);
  end if;
  return e;
end $$;

create or replace function public.threads_kt_nap(items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  it jsonb; i int := 0; e text[]; k text; c jsonb; j int;
  v_ngay date; v_so int; v_ma text; v_nguon text; v_code text; v_goc text; v_loai text;
  v_chu text; v_bl text; v_anh_bl text; v_tg text; v_ds text[]; v_anh text[]; v_cheo jsonb; v_cchu text;
  dat jsonb := '[]'::jsonb; loi jsonb := '[]'::jsonb;
  cac_ma text[] := '{}'; dung jsonb := '{}'::jsonb; nguon_lo jsonb := '{}'::jsonb; a text; n int;
  KHOA constant text[] := array['ngay', 'so', 'nguon', 'tac_gia_goc', 'goc', 'loai', 'chu', 'binh_luan_dau', 'anh', 'anh_bl', 'binh_luan_cheo'];
begin
  if jsonb_typeof(items) <> 'array' then raise exception 'items phải là mảng'; end if;
  if jsonb_array_length(items) = 0 then raise exception 'items rỗng'; end if;
  if jsonb_array_length(items) > 25 then raise exception 'Tối đa 25 bài mỗi lần gọi'; end if;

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
      if not k = any(KHOA) then e := e || format('trường "%s" không nhận (chỉ các trường trong hướng dẫn)', k); end if;
    end loop;

    begin
      if coalesce(it ->> 'ngay', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'x'; end if;
      v_ngay := (it ->> 'ngay')::date;
    exception when others then e := e || 'ngay phải dạng YYYY-MM-DD'::text; end;
    if coalesce(it ->> 'so', '') ~ '^\d{1,2}$' and (it ->> 'so')::int between 1 and 99 then v_so := (it ->> 'so')::int;
    else e := e || 'so phải từ 01 đến 99'::text; end if;
    if v_ngay is not null and v_so is not null then v_ma := 'KT-' || to_char(v_ngay, 'YYYYMMDD') || '-' || lpad(v_so::text, 2, '0'); end if;

    v_nguon := btrim(coalesce(it ->> 'nguon', ''));
    v_code := substring(v_nguon from '^https://(?:www\.)?threads\.(?:com|net)/@[^/\s?#]{1,60}/post/([A-Za-z0-9_-]{3,60})');
    if v_code is null then e := e || 'nguon: không phải link bài Threads (https://www.threads.com/@nick/post/MÃ)'::text;
    else v_nguon := 'https://www.threads.com/@' || substring(v_nguon from '/@([^/\s?#]{1,60})/post/') || '/post/' || v_code; end if;
    v_tg := nullif(left(btrim(coalesce(it ->> 'tac_gia_goc', '')), 100), '');

    v_goc := btrim(coalesce(it ->> 'goc', ''));
    if v_goc not in ('meo', 'hoi-dap', 'chuan-dau-ra', 'de-key', 'gioi-thieu', 'nhat-ky', 'luyen-part') then
      e := e || format('góc "%s" không hợp lệ (chỉ meo, hoi-dap, chuan-dau-ra, de-key, gioi-thieu, nhat-ky, luyen-part)', v_goc); end if;
    v_loai := btrim(coalesce(it ->> 'loai', ''));
    if v_loai not in ('hoi', 'danh-sach', 'gioi-thieu', 'khac', 'giau-ten', 'moi') then
      e := e || format('loai "%s" không hợp lệ (chỉ hoi, danh-sach, gioi-thieu, khac, giau-ten, moi)', v_loai); end if;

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

    -- 4 bình luận chéo: mảng chuỗi, hoặc mảng {xung, chu}
    v_cheo := '[]'::jsonb;
    if jsonb_typeof(it -> 'binh_luan_cheo') is distinct from 'array' or jsonb_array_length(it -> 'binh_luan_cheo') <> 4 then
      e := e || 'binh_luan_cheo phải là mảng đúng 4 bình luận'::text;
    else
      j := 0;
      for c in select * from jsonb_array_elements(it -> 'binh_luan_cheo') loop
        j := j + 1;
        v_cchu := btrim(case jsonb_typeof(c) when 'string' then c #>> '{}' when 'object' then coalesce(c ->> 'chu', '') else '' end, E' \n\r\t');
        e := e || public.threads_kt_kiem_cheo('bình luận chéo ' || j, v_cchu);
        v_cheo := v_cheo || jsonb_build_object('xung', case when jsonb_typeof(c) = 'object' then nullif(left(btrim(coalesce(c ->> 'xung', '')), 30), '') end, 'chu', v_cchu);
      end loop;
    end if;

    -- ảnh bài: 1 hoặc 2 (chuỗi "a; b" hoặc mảng), ảnh bình luận: 1
    v_anh := '{}';
    if jsonb_typeof(it -> 'anh') = 'array' then
      select coalesce(array_agg(btrim(x)), '{}') into v_anh from jsonb_array_elements_text(it -> 'anh') x where btrim(x) <> '';
    elsif jsonb_typeof(it -> 'anh') = 'string' then
      select coalesce(array_agg(btrim(x)), '{}') into v_anh from regexp_split_to_table(it ->> 'anh', ';') x where btrim(x) <> '';
    end if;
    v_anh := array(select x from unnest(v_anh) x where lower(x) not in ('khong', 'không'));
    v_anh_bl := nullif(btrim(coalesce(it ->> 'anh_bl', '')), '');
    if lower(coalesce(v_anh_bl, '')) in ('khong', 'không') then v_anh_bl := null; end if;
    if cardinality(v_anh) > 2 then e := e || format('%s ảnh bài (tối đa 2)', cardinality(v_anh)); end if;
    if cardinality(v_anh) = 2 and v_anh[1] = v_anh[2] then e := e || '2 ảnh bài trùng nhau'::text; end if;
    if v_loai = 'hoi' and v_anh_bl is not null then e := e || 'bài hỏi không có ảnh bình luận'::text; end if;
    if v_anh_bl is not null and v_anh_bl = any(v_anh) then e := e || 'ảnh bình luận trùng ảnh của chính bài'::text; end if;
    v_ds := v_anh[1:2] || array_remove(array[v_anh_bl], null);
    foreach a in array v_ds loop
      if not exists (select 1 from public.threads_kt_anh where goc = a) then
        e := e || format('ảnh %s không có trong danh sách ảnh Kỳ Tích (chỉ ảnh mt-, uu_tien chinh, máy tính đã tải lên)', a);
      elsif v_ngay is not null then
        select count(*) into n from public.threads_kho_bai b
        where b.kenh = 'kytich' and b.ngay_goi_y = v_ngay and not (b.ma = any(cac_ma)) and ('kt-' || a) in (b.anh, b.anh2, b.anh_bl);
        n := n + coalesce((dung ->> (v_ngay::text || '|' || a))::int, 0);
        if n >= 2 then e := e || format('ảnh %s đã dùng 2 lần trong ngày %s', a, to_char(v_ngay, 'DD/MM')); end if;
      end if;
    end loop;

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

    insert into public.threads_kho_bai as t (ma, kenh, ngay_goi_y, stt, loai, chu, binh_luan_dau, anh, anh2, anh_bl, binh_luan_cheo, nguon, tac_gia_goc, cap_nhat)
    values (v_ma, 'kytich', v_ngay, v_so, case when v_goc = 'gioi-thieu' then 'web' else v_goc end, v_chu, nullif(v_bl, ''),
            case when v_anh[1] is null then null else 'kt-' || v_anh[1] end, case when v_anh[2] is null then null else 'kt-' || v_anh[2] end,
            case when v_anh_bl is null then null else 'kt-' || v_anh_bl end, v_cheo, v_nguon, v_tg, now())
    on conflict (ma) do update set ngay_goi_y = excluded.ngay_goi_y, stt = excluded.stt, loai = excluded.loai, chu = excluded.chu,
      binh_luan_dau = excluded.binh_luan_dau, anh = excluded.anh, anh2 = excluded.anh2, anh_bl = excluded.anh_bl,
      binh_luan_cheo = excluded.binh_luan_cheo, nguon = excluded.nguon, tac_gia_goc = excluded.tac_gia_goc, cap_nhat = now()
    where t.kenh = 'kytich';

    foreach a in array v_ds loop
      dung := jsonb_set(dung, array[v_ngay::text || '|' || a], to_jsonb(coalesce((dung ->> (v_ngay::text || '|' || a))::int, 0) + 1));
    end loop;
    nguon_lo := nguon_lo || jsonb_build_object(v_code, lpad(v_so::text, 2, '0'));
    dat := dat || jsonb_build_object('muc', i, 'ngay', v_ngay, 'so', lpad(v_so::text, 2, '0'), 'ma', v_ma);
  end loop;
  return jsonb_build_object('so_dat', jsonb_array_length(dat), 'so_loi', jsonb_array_length(loi), 'dat', dat, 'loi', loi);
end $$;

revoke all on function public.threads_kt_kiem_chu(text, text), public.threads_kt_kiem_cheo(text, text), public.threads_kt_nap(jsonb)
  from public, anon, authenticated;

select (select count(*) from public.threads_kt_anh) as so_anh,
       (select count(*) from public.threads_kho_bai where kenh = 'kytich') as bai_kytich;
