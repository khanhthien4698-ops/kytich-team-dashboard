-- 030 (28/12/2026): Threads riêng của Thiện. Muse nạp 2 thứ, CHỈ Thiện (và bot) đọc được:
--   loai 'bai' : bài Thiện tự đăng hằng ngày
--   loai 'rep' : link bài người khác về TOEIC + câu trả lời soạn sẵn, Thiện tự comment
-- Muse gọi: POST /rest/v1/rpc/muse_nap_threads_rieng {"items":[...]} với apikey anon + x-muse-key như SQL 010.
-- Chạy lại nhiều lần vẫn an toàn. Không đụng bảng cũ. Hoàn tác ở cuối file.

create table if not exists public.threads_rieng (
  id            uuid primary key default gen_random_uuid(),
  loai          text not null check (loai in ('bai', 'rep')),
  ma            text not null unique,
  ngay          date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  link          text,
  tac_gia       text,
  trich         text,
  dang_luc      text,
  chu           text not null,
  binh_luan_dau text,
  anh           text,
  trang_thai    text not null default 'moi' check (trang_thai in ('moi', 'xong', 'bo')),
  xong_luc      timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists threads_rieng_ds on public.threads_rieng (loai, trang_thai, created_at desc);

alter table public.threads_rieng enable row level security;
revoke all on public.threads_rieng from anon, authenticated, public;
grant select on public.threads_rieng to authenticated;
grant update (trang_thai, xong_luc) on public.threads_rieng to authenticated;
drop policy if exists threads_rieng_read on public.threads_rieng;
drop policy if exists threads_rieng_upd on public.threads_rieng;
create policy threads_rieng_read on public.threads_rieng for select to authenticated
  using ((select public.is_owner()) or (select public.is_bot()));
create policy threads_rieng_upd on public.threads_rieng for update to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

create or replace function public.muse_nap_threads_rieng(items jsonb, p_key text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  it jsonb; i int := 0; n int; added int := 0; dup int := 0; errs jsonb := '[]'::jsonb;
  v_loai text; v_link text; v_chu text; v_bl text; v_ma text; v_ca text; v_loi text[];
  lam_o constant text := '(làm|lam)\s+(ở|bên|tại|cho)|bên\s+(t|tui|mình)\y|nhà\s+(t|tui|mình)\y';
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
    if v_ca ~* 'https?://|www\.|\.vn\y|\.com\y|\.app\y' then v_loi := array_append(v_loi, 'có link hoặc tên miền'); end if;
    if v_ca ~ '—|–' then v_loi := array_append(v_loi, 'có gạch dài'); end if;
    if v_ca ~* 'kỳ\s*tích|ky\s*tich|aptis' then v_loi := array_append(v_loi, 'nhắc Kỳ Tích hoặc Aptis'); end if;
    if v_ca ~* 'đề\s+thật|\yleak\y|lộ\s+đề|y\s*chang|cam\s+kết|bao\s+đậu|chắc\s+chắn\s+đậu|bao\s+điểm' then v_loi := array_append(v_loi, 'từ cấm'); end if;
    if v_ca ~* 'free\s+hết|mở\s+free|mở\s+miễn\s+phí|không\s+giới\s+hạn' then v_loi := array_append(v_loi, 'ý mở miễn phí (đã tắt từ 28/12)'); end if;
    -- Thiện chốt 28/12: câu rep nào cũng nhắc EPIX. Nhắc EPIX thì phải nói mình làm ở đó.
    if v_loai = 'rep' and v_chu !~* 'epix' then v_loi := array_append(v_loi, 'câu rep chưa nhắc EPIX'); end if;
    if v_ca ~* 'epix' and v_ca !~* lam_o then v_loi := array_append(v_loi, 'nhắc EPIX mà chưa nói mình làm ở đó'); end if;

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

    insert into public.threads_rieng (loai, ma, link, tac_gia, trich, dang_luc, chu, binh_luan_dau, anh)
    values (v_loai, v_ma, v_link, left(it ->> 'tac_gia', 60), left(it ->> 'trich', 600), left(it ->> 'dang_luc', 40), v_chu, v_bl,
      nullif(left(btrim(coalesce(it ->> 'anh', '')), 80), ''))
    on conflict (ma) do nothing;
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

-- HOÀN TÁC: drop function if exists public.muse_nap_threads_rieng(jsonb, text); drop table if exists public.threads_rieng;
