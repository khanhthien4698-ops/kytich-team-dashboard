-- 023 (01/12/2026): trang "Cả đội" báo "canceling statement due to statement timeout".
-- Nguyên nhân: luật RLS gọi is_member()/is_admin()/is_bot()/my_member_id()/my_role() cho TỪNG DÒNG
-- (seed_ideas đã ~27 nghìn dòng, mỗi lần gọi lại tra bảng members) -> đếm/đọc chậm, quá 8 giây thì bị huỷ.
-- Sửa: bọc các hàm đó thành (select ...) để Postgres tính 1 lần cho cả câu lệnh. Quyền đọc/ghi giữ y hệt.
-- Chạy lại nhiều lần không sao (đã bọc rồi thì bỏ qua).
do $$
declare p record; q text; c text; s text;
begin
  for p in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := p.qual; c := p.with_check; s := '';
    if q is not null and q !~ 'SELECT (public\.)?(is_member|is_admin|is_bot|my_member_id|my_role)\(\)' then
      q := regexp_replace(q, '(public\.)?(is_member|is_admin|is_bot|my_member_id|my_role)\(\)', '(SELECT public.\2())', 'g');
      if q <> p.qual then s := s || format(' using (%s)', q); end if;
    end if;
    if c is not null and c !~ 'SELECT (public\.)?(is_member|is_admin|is_bot|my_member_id|my_role)\(\)' then
      c := regexp_replace(c, '(public\.)?(is_member|is_admin|is_bot|my_member_id|my_role)\(\)', '(SELECT public.\2())', 'g');
      if c <> p.with_check then s := s || format(' with check (%s)', c); end if;
    end if;
    if s <> '' then
      execute format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename) || s;
      raise notice 'sửa %.%', p.tablename, p.policyname;
    end if;
  end loop;
end $$;

-- Kiểm: số luật đã bọc (mong đợi > 0) và số luật còn gọi hàm trần (mong đợi 0)
select
  count(*) filter (where x ~ 'SELECT (public\.)?(is_member|is_admin|is_bot|my_member_id|my_role)\(\)') as da_boc,
  count(*) filter (where regexp_replace(x, 'SELECT (public\.)?(is_member|is_admin|is_bot|my_member_id|my_role)\(\)', '', 'g') ~ '(is_member|is_admin|is_bot|my_member_id|my_role)\(\)') as con_tran
from (select coalesce(qual,'') || ' ' || coalesce(with_check,'') as x from pg_policies where schemaname = 'public') t;
