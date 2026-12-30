-- 034: Cả đội xem được bảng Lịch đi làm (Thiện yêu cầu 30/12/2026).
-- Trước: nhân viên chỉ thấy lịch của mình. Giờ: thành viên nào cũng xem được lịch của người ĐANG bật "Điền lịch tuần" (hiện chỉ Châu).
-- Người đã tắt điền lịch (Quyên) thì lịch cũ vẫn giữ trong bảng, chỉ Thiện, bot và chính người đó đọc được.
-- Chỉ đổi quyền XEM. Quyền nộp và sửa giữ nguyên như SQL 009. Chạy lại nhiều lần vẫn an toàn.
begin;
drop policy if exists work_schedules_read on public.work_schedules;
create policy work_schedules_read on public.work_schedules for select to authenticated
  using (
    public.is_admin() or public.is_bot() or member_id = public.my_member_id()
    or (public.is_member() and exists (
      select 1 from public.members m where m.id = work_schedules.member_id and m.active and m.fills_schedule))
  );
commit;
