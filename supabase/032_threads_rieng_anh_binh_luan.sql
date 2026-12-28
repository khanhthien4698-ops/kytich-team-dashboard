-- 032 (28/12/2026): thêm ảnh bình luận đầu cho hàng Threads riêng (Muse gửi trường anh_binh_luan).
-- Chỉ thêm 1 cột và thay thân hàm của SQL 031. Chạy lại nhiều lần vẫn an toàn.

alter table public.threads_rieng add column if not exists anh_bl text;

create or replace function public.muse_nap_threads_rieng(items jsonb, p_key text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  it jsonb; i int := 0; n int; added int := 0; dup int := 0; errs jsonb := '[]'::jsonb;
  v_loai text; v_link text; v_chu text; v_bl text; v_ma text; v_ca text; v_loi text[];
begin
  perform public.muse_kiem_ma(p_key, 'nap_threads_rieng');
  if jsonb_typeof(items) <> 'array' then raise exception 'items phải là mảng'; end if;
  if jsonb_array_length(items) > 50 then raise exception 'Tối đa 50 mục mỗi lần gọi'; end if;

  for it in select * from jsonb_array_elements(items) loop
    i := i + 1;
    v_loai := it ->> 'loai';
    v_chu := btrim(coalesce(it ->> 'chu', ''));
    v_bl := nullif(btrim(coalesce(it ->> 'binh_luan_dau', '')), '');
    v_link := nullif(split_part(btrim(coalesce(it ->> 'link', '')), '?', 1), '');
    v_ca := v_chu || ' ' || coalesce(v_bl, '');
    v_loi := '{}';

    if coalesce(v_loai, '') not in ('bai', 'rep') then v_loi := array_append(v_loi, 'loai phải là bai hoặc rep'); end if;
    if v_chu = '' or char_length(v_chu) > 480 then v_loi := array_append(v_loi, 'chữ trống hoặc quá 480 ký tự'); end if;
    if char_length(coalesce(v_bl, '')) > 480 then v_loi := array_append(v_loi, 'bình luận đầu quá 480 ký tự'); end if;
    if v_link is not null and v_link !~ '^https://www\.threads\.(com|net)/@[^/\s]{1,60}/post/[A-Za-z0-9_-]{3,60}$' then
      v_loi := array_append(v_loi, 'link phải là https://www.threads.com/@nick/post/MÃ');
    end if;
    if v_loai = 'rep' and v_link is null then v_loi := array_append(v_loi, 'rep thiếu link bài cần trả lời'); end if;
    -- chỉ cho ghi tên miền epixtoeic.vn (gỡ nó ra rồi mới dò link), tên miền khác vẫn chặn
    if regexp_replace(v_ca, '(?<![A-Za-z0-9.-])(https?://)?(www\.)?epixtoeic\.vn(?![A-Za-z0-9-]|\.[A-Za-z0-9])', '', 'gi')
       ~* 'https?://|www\.|\.vn\y|\.com\y|\.app\y' then v_loi := array_append(v_loi, 'có link hoặc tên miền'); end if;
    if v_ca ~ '—|–' then v_loi := array_append(v_loi, 'có gạch dài'); end if;
    if v_ca ~* 'kỳ\s*tích|ky\s*tich|aptis' then v_loi := array_append(v_loi, 'nhắc Kỳ Tích hoặc Aptis'); end if;
    if v_ca ~* 'đề\s+thật|\yleak\y|lộ\s+đề|y\s*chang|cam\s+kết|bao\s+đậu|chắc\s+chắn\s+đậu|bao\s+điểm' then v_loi := array_append(v_loi, 'từ cấm'); end if;
    if v_loai = 'rep' and v_chu !~* 'epix' then v_loi := array_append(v_loi, 'câu rep chưa nhắc EPIX'); end if;

    if array_length(v_loi, 1) is not null then
      errs := errs || jsonb_build_object('muc', i, 'loi', to_jsonb(v_loi));
      continue;
    end if;

    v_ma := case when v_loai = 'rep' then 'R-' || substring(v_link from '/post/([A-Za-z0-9_-]+)$') else 'B-' || md5(v_chu) end;
    -- câu rep chép y nguyên cho nhiều bài dễ bị Threads coi là spam
    if exists (select 1 from public.threads_rieng where loai = v_loai and chu = v_chu and ma <> v_ma) then
      errs := errs || jsonb_build_object('muc', i, 'loi', to_jsonb(array['trùng y nguyên chữ của mục đã nạp']));
      continue;
    end if;

    insert into public.threads_rieng as t (loai, ma, link, tac_gia, trich, dang_luc, chu, binh_luan_dau, anh, anh_bl)
    values (v_loai, v_ma, v_link, left(it ->> 'tac_gia', 60), left(it ->> 'trich', 600), left(it ->> 'dang_luc', 40), v_chu, v_bl,
      nullif(left(btrim(coalesce(it ->> 'anh', '')), 80), ''),
      nullif(left(btrim(coalesce(it ->> 'anh_binh_luan', it ->> 'anh_bl', '')), 80), ''))
    -- nạp lại bài cũ kèm ảnh thì chỉ điền chỗ ảnh còn trống, không đụng chữ và trạng thái
    on conflict (ma) do update set anh = coalesce(t.anh, excluded.anh), anh_bl = coalesce(t.anh_bl, excluded.anh_bl)
      where (t.anh is null and excluded.anh is not null) or (t.anh_bl is null and excluded.anh_bl is not null);
    get diagnostics n = row_count;
    if n = 1 then added := added + 1; else dup := dup + 1; end if;
  end loop;

  insert into public.muse_calls (fn, ok, added, note)
  values ('nap_threads_rieng', true, added, format('%s trùng, %s lỗi', dup, jsonb_array_length(errs)));
  return jsonb_build_object('them', added, 'trung', dup, 'loi', errs);
end $$;

revoke all on function public.muse_nap_threads_rieng(jsonb, text) from public, anon, authenticated;
grant execute on function public.muse_nap_threads_rieng(jsonb, text) to anon, authenticated;

select 'ok' as ket_qua;
