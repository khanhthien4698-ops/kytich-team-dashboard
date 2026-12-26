import { createClient } from '@supabase/supabase-js'
import { demoClient } from './demo.js'
import { addDays } from './date.js'

export const DEMO = import.meta.env.VITE_DEMO === '1'
const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const LOGIN_DOMAIN = import.meta.env.VITE_LOGIN_DOMAIN || 'aptiskytich.vn'
export const CONFIGURED = DEMO || Boolean(URL && KEY)

export const sb = DEMO ? demoClient : CONFIGURED ? createClient(URL, KEY) : null

// Đổi lỗi tiếng Anh của Supabase sang tiếng Việt cho dễ hiểu
function vi(error) {
  const m = error?.message || String(error)
  if (/Invalid login credentials/i.test(m)) return 'Sai tên đăng nhập hoặc mật khẩu.'
  if (/row-level security/i.test(m)) return 'Bạn không có quyền làm việc này.'
  if (/url_check/i.test(m)) return 'Link phải bắt đầu bằng http:// hoặc https://'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Mất kết nối mạng, thử lại nhé.'
  return m
}

async function q(promise) {
  const { data, error } = await promise
  if (error) throw new Error(vi(error))
  return data
}
// Supabase trả tối đa 1000 dòng mỗi lần: bảng nhiều dòng (bài seeding cả tháng > 1000) phải lấy theo trang,
// không thì mất các ngày cuối (vụ lịch tháng 12 hiện 0% từ 13/12, sửa 15/12). make() tạo câu truy vấn mới, có order cố định.
async function qAll(make, size = 1000) {
  const out = []
  for (let i = 0; ; i += size) {
    const rows = await q(make().range(i, i + size - 1))
    out.push(...rows)
    if (rows.length < size) return out
  }
}

// ---------- Đăng nhập ----------
export function toEmail(login) {
  const s = login.trim().toLowerCase()
  return s.includes('@') ? s : `${s}@${LOGIN_DOMAIN}`
}
export const signIn = (login, password) => q(sb.auth.signInWithPassword({ email: toEmail(login), password }))
export const signOut = () => sb.auth.signOut()
export const changePassword = (password) => q(sb.auth.updateUser({ password }))

export async function getMe(email) {
  return q(sb.from('members').select('*').eq('login_email', email.toLowerCase()).eq('active', true).maybeSingle())
}

// ---------- Danh mục ----------
export const listMembers = () => q(sb.from('members').select('*').order('sort_order').order('name'))
export const listRoutines = (memberId) => {
  let s = sb.from('routines').select('*')
  if (memberId) s = s.eq('member_id', memberId)
  return q(s.order('sort_order').order('created_at'))
}
export const listGroups = () => q(sb.from('seed_groups').select('*').order('sort_order').order('name'))

// ---------- Một ngày của một người ----------
export async function getDay(memberId, date) {
  const [checks, extras, posts, notes, reports] = await Promise.all([
    q(sb.from('daily_checks').select('*').eq('member_id', memberId).eq('date', date)),
    q(sb.from('extra_tasks').select('*').eq('member_id', memberId).eq('date', date).order('created_at')),
    q(sb.from('seeding_posts').select('*').eq('member_id', memberId).eq('date', date).order('created_at')),
    q(sb.from('day_notes').select('*').eq('member_id', memberId).eq('date', date)),
    q(sb.from('team_reports').select('*').eq('member_id', memberId).eq('date', date)),
  ])
  return { checks, extras, posts, note: notes[0] || null, report: reports[0] || null }
}

export const saveCheck = (row) =>
  q(sb.from('daily_checks').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'date,member_id,routine_id' }).select().single())

export const addExtra = (row) => q(sb.from('extra_tasks').insert(row).select().single())
export const updateExtra = (id, patch) => q(sb.from('extra_tasks').update(patch).eq('id', id))
export const deleteExtra = (id) => q(sb.from('extra_tasks').delete().eq('id', id))

export const addPost = (row) => q(sb.from('seeding_posts').insert(row).select().single())
export const deletePost = (id) => q(sb.from('seeding_posts').delete().eq('id', id))

export const saveDayNote = (row) =>
  q(sb.from('day_notes').upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'date,member_id' }).select().single())

// ---------- Gợi ý seeding ----------
export const listIdeas = (date) => q(sb.from('seed_ideas').select('*').eq('date', date).order('created_at'))
export async function takeIdea(id) {
  const ok = await q(sb.rpc('take_idea', { p_idea: id }))
  if (!ok) throw new Error('Thẻ này vừa có người khác lấy rồi.')
}
export const releaseIdea = (id) => q(sb.rpc('release_idea', { p_idea: id }))

// ---------- Bảng tổng (admin) ----------
export async function getRange(from, to) {
  const r = (t) => q(sb.from(t).select('*').gte('date', from).lte('date', to))
  const posts = qAll(() => sb.from('seeding_posts').select('*').gte('date', from).lte('date', to).order('id'))
  const [checks, extras, notes] = await Promise.all([r('daily_checks'), r('extra_tasks'), r('day_notes')])
  return { checks, extras, posts: await posts, notes }
}
// Tiến độ theo ngày (Cả đội): việc, bài seeding, bài cần trả lời còn mở, comment Threads được giao + đã tích
export async function getProgressRange(from, to, groups, targetFrom) {
  const [base, reviews] = await Promise.all([getRange(from, to), listReviewsSince(from)])
  const open = (await qAll(() => sb.from('seed_targets').select('date,status,assigned_to,taken_by,group_name').in('status', ['new', 'taken']).gte('date', targetFrom).order('id')))
    .filter((t) => groups.includes(t.group_name))
  const th = {}, thDone = []
  try {
    const { data } = await sb.from('threads_reports').select('ngay,seeding:data->seeding,bai:data->bai').gte('ngay', from).lte('ngay', to)
    for (const r of data || []) th[r.ngay] = [...(r.seeding || []), ...(r.bai || []).filter((x) => x.nv && x.link)].map((x) => ({ link: x.link, giao: x.giao }))
    thDone.push(...await qAll(() => sb.from('threads_seed_done').select('ngay,link').gte('ngay', from).lte('ngay', to).order('ngay').order('link')).catch(() => []))
  } catch { /* chưa có bảng Threads thì bỏ qua */ }
  return { ...base, reviews, open, th, thDone }
}
export const listIdeasRange = (from, to) => q(sb.from('seed_ideas').select('*').gte('date', from).lte('date', to))
export const listReports = (from, to) =>
  q(sb.from('team_reports').select('*').gte('date', from).lte('date', to).order('date', { ascending: false }))

// ---------- Cài đặt (admin) ----------
function saver(table) {
  return ({ id, ...row }) =>
    id ? q(sb.from(table).update(row).eq('id', id).select().single()) : q(sb.from(table).insert(row).select().single())
}
export const saveMember = saver('members')
export const saveRoutine = saver('routines')
export const saveGroup = saver('seed_groups')

// ---------- Bot chấm seeding ----------
// Review được bot ghi vào hôm sau, nên lọc theo checked_at từ ngày bắt đầu (giờ VN).
export const listReviewsSince = (fromDate) =>
  qAll(() => sb.from('seeding_reviews').select('*').gte('checked_at', fromDate + 'T00:00:00+07:00').order('id'))
export const getFeedback = (memberId, date) =>
  q(sb.from('member_feedback').select('*').eq('member_id', memberId).eq('date', date).maybeSingle())
export const listFeedback = (from, to) =>
  q(sb.from('member_feedback').select('*').gte('date', from).lte('date', to))
export const listPostsRange = (from, to) =>
  qAll(() => sb.from('seeding_posts').select('*').gte('date', from).lte('date', to).order('id'))

// ---------- Cơ hội seeding (bài người khác đáng vào comment) ----------
export const listTargets = (from, to) =>
  q(sb.from('seed_targets').select('*').gte('date', from).lte('date', to).order('created_at'))
// Bài cần comment không hết hạn theo ngày: lấy mọi bài còn mở + bài đã comment/bỏ qua 14 ngày gần nhất
// 26/12: lọc group + ngày ngay ở máy chủ. Trước đó tải cả bài của group đã bỏ về rồi mới lọc, góp phần làm vượt băng thông Supabase.
export async function listActiveTargets(today, groups, from) {
  const t = () => sb.from('seed_targets').select('*').in('group_name', groups).gte('date', from)
  const from14 = addDays(today, -14)
  const [open, commented, skipped] = await Promise.all([
    q(t().in('status', ['new', 'taken']).order('created_at', { ascending: false })),
    q(t().eq('status', 'commented').gte('date', from14).gte('taken_at', today + 'T00:00:00+07:00').order('created_at', { ascending: false })),
    q(t().eq('status', 'skipped').gte('date', from14).order('created_at', { ascending: false })),
  ])
  return [...open, ...commented, ...skipped]
}
// Bảng tổng chỉ đếm bài còn mở nên chỉ lấy vài cột
export const listOpenTargets = (groups, from) =>
  qAll(() => sb.from('seed_targets').select('id,date,group_name,status,assigned_to,taken_by').in('group_name', groups).gte('date', from).in('status', ['new', 'taken']).order('id'))
export async function takeTarget(id) {
  const ok = await q(sb.rpc('take_target', { p_target: id }))
  if (!ok) throw new Error('Cơ hội này vừa có người khác nhận rồi.')
}
export async function setTargetStatus(id, status) {
  const ok = await q(sb.rpc('set_target_status', { p_target: id, p_status: status }))
  if (!ok) throw new Error('Không đổi được trạng thái (có thể người khác đã nhận).')
}
export const completeTarget = (id, url) => q(sb.rpc('complete_target', { p_target: id, p_url: url }))
// Trả lời xong: lưu câu đã comment (bot kiểm tra sáng hôm sau)
export const answerTarget = (id, text) => q(sb.rpc('answer_target', { p_target: id, p_text: text }))

// Kho ý tưởng chung: 30 câu chưa ai lấy + các câu đang/đã đăng trong 7 ngày
export async function listIdeaPool(today) {
  const [free, taken] = await Promise.all([
    q(sb.from('seed_ideas').select('*').is('taken_by', null).is('skipped_at', null).like('angle', 'meta:%').order('created_at', { ascending: false }).limit(30)),
    q(sb.from('seed_ideas').select('*').gte('taken_at', addDays(today, -7) + 'T00:00:00+07:00').order('taken_at', { ascending: false })),
  ])
  return { free, taken }
}
export async function countFreeIdeas() {
  const { data, count, error } = await sb.from('seed_ideas').select('id', { count: 'exact', head: true }).is('taken_by', null).is('skipped_at', null)
  if (error) throw new Error(error.message)
  return count ?? data?.length ?? 0
}
// Sửa link của dòng seeding (chủ dòng hoặc admin)
export const updatePostUrl = (id, url) => q(sb.from('seeding_posts').update({ url }).eq('id', id))
// Báo cáo đối thủ (bảng có từ SQL 005; chưa có bảng thì trả rỗng để web không lỗi)
// ---------- Affiliate (SQL 008): mã giảm giá của từng bạn, đơn đã trả tiền, tháng đã trả hoa hồng ----------
// RLS: Thiện thấy cả đội, nhân viên chỉ thấy của mình. Chưa chạy SQL 008 thì trả null (ẩn mục).
export async function listAffiliate(fromMonth) {
  const [c, o, p] = await Promise.all([
    sb.from('affiliate_codes').select('*'),
    sb.from('affiliate_orders').select('*').gte('month', fromMonth).order('paid_at', { ascending: false }),
    sb.from('affiliate_payouts').select('*').gte('month', fromMonth),
  ])
  if (c.error || o.error || p.error) return null
  return { codes: c.data || [], orders: o.data || [], payouts: p.data || [] }
}
export const setAffiliatePaid = (member_id, month, paid) =>
  q(sb.from('affiliate_payouts').upsert({ member_id, month, paid, paid_at: paid ? new Date().toISOString() : null }, { onConflict: 'member_id,month' }))

// ---------- Lịch đi làm theo tuần (SQL 009) ----------
// Chưa chạy SQL 009 thì trả null (ẩn mục). Nhân viên chỉ thêm được, không sửa (RLS); Thiện sửa được.
export async function listSchedules(weeks, memberId) {
  let s = sb.from('work_schedules').select('*').in('week_start', weeks)
  if (memberId) s = s.eq('member_id', memberId)
  const { data, error } = await s
  return error ? null : data || []
}
export const submitSchedule = (member_id, week_start, days) =>
  q(sb.from('work_schedules').insert({ member_id, week_start, days, submitted_at: new Date().toISOString() }))
export const adminSaveSchedule = (member_id, week_start, days) =>
  q(sb.from('work_schedules').upsert({ member_id, week_start, days, edited_by_admin_at: new Date().toISOString() }, { onConflict: 'member_id,week_start' }))

// ---------- Kết nối Muse (SQL 010): chỉ chủ (Thiện) thấy mục này ở Cài đặt ----------
export const MUSE_BASE = URL ? URL.replace(/\/$/, '') + '/rest/v1/rpc/' : ''
export const MUSE_APIKEY = KEY || ''
export async function museStatus() {
  const [k, c] = await Promise.all([
    sb.from('muse_keys').select('key_hint,created_at,revoked_at,last_used_at').order('created_at', { ascending: false }).limit(5),
    sb.from('muse_calls').select('at,fn,ok,added,note').order('at', { ascending: false }).limit(10),
  ])
  if (k.error) return null
  return { keys: k.data || [], calls: c.error ? [] : c.data || [] }
}
export const museCreateKey = () => q(sb.rpc('muse_tao_ma'))
export const museRevoke = () => q(sb.rpc('muse_thu_hoi_ma'))

export async function listMarketReports(limit = 7) {
  const { data, error } = await sb.from('market_reports').select('*').order('date', { ascending: false }).limit(limit)
  return error ? [] : data || []
}
export const skipIdea = (id) => q(sb.rpc('skip_idea', { p_idea: id }))
export const listSkippedIdeasSince = (since) =>
  q(sb.from('seed_ideas').select('id,question,skipped_by,skipped_at').gte('skipped_at', since).order('skipped_at', { ascending: false }))

// ---------- Comment seeding Threads (bot chia trong threads_reports.data.seeding[].giao; tích ở threads_seed_done) ----------
// Bảng threads_seed_done chưa có (chưa chạy SQL 014) thì trả done = null để giao diện báo, không lỗi cả trang.
export async function getThreadsSeeding(date) {
  try {
    const { data } = await sb.from('threads_reports').select('data').eq('ngay', date).maybeSingle()
    const r = await sb.from('threads_seed_done').select('link,member_id,done_at').eq('ngay', date)
    // items: comment seeding bài người khác; own: bài của các nick mình cần nhân viên vào comment (bai[].nv)
    const own = (data?.data?.bai || []).filter((x) => x.nv && x.link)
    return { items: data?.data?.seeding || [], own, done: r.error ? null : r.data }
  } catch { return { items: [], own: [], done: null } }
}
export const markThreadsDone = (ngay, link, member_id) => q(sb.from('threads_seed_done').insert({ ngay, link, member_id }))
export const unmarkThreadsDone = (ngay, link) => q(sb.from('threads_seed_done').delete().eq('ngay', ngay).eq('link', link))
