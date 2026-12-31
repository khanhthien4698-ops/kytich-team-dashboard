// Chế độ DEMO (npm run demo): giả lập một phần API Supabase trong bộ nhớ trình duyệt,
// để xem giao diện khi chưa có project Supabase. Không dùng cho thật.
import { vnToday, addDays } from './date.js'

const uid = () => crypto.randomUUID()
const today = vnToday()
const DOMAIN = 'aptiskytich.vn'

function seed() {
  const m = (name, login, role, quota, sort) => ({ id: uid(), name, login_email: `${login}@${DOMAIN}`, role, seeding_quota: quota ? 2 : 0, comment_quota: quota ? 5 : 0, active: true, sort_order: sort })
  const members = [
    m('Thiện', 'thien', 'admin', 0, 0),
    m('Mẫu An', 'thanhvien1', 'staff', 5, 1),
    m('Mẫu Châu', 'thanhvien2', 'staff', 5, 2),
    m('Mẫu Quyên', 'thanhvien3', 'staff', 5, 3),
    m('Bot sáng', 'bot', 'bot', 0, 99),
  ]
  const staff = members.filter((x) => x.role === 'staff')
  const routines = []
  for (const s of staff)
    ['Xem gợi ý nội dung hôm nay, nhận thẻ', 'Trả lời tin nhắn / comment trên page', 'Ghi lại câu hỏi hay của học viên'].forEach((title, i) =>
      routines.push({ id: uid(), member_id: s.id, title, note: i === 2 ? 'Ghi vào file chung' : null, sort_order: i + 1, active: true }))
  const groups = ['Cộng đồng ôn thi Aptis', 'Aptis ESOL - Chia sẻ đề thi', 'Luyện thi Aptis B1 B2', 'Hội sinh viên thi Aptis'].map((name, i) => ({ id: uid(), name, url: 'https://facebook.com/groups/demo' + i, active: true, sort_order: i }))
  const daily_checks = [], seeding_posts = [], extra_tasks = [], day_notes = []
  // 7 ngày qua: TV1 chăm, TV2 lưng chừng, TV3 có ngày bỏ
  for (let k = 30; k >= 0; k--) {
    const date = addDays(today, -k)
    staff.forEach((s, si) => {
      const rs = routines.filter((r) => r.member_id === s.id)
      const doneN = k === 0 ? [2, 1, 0][si] : si === 0 ? 3 : si === 1 ? 2 : k % 3 === 0 ? 0 : 3
      const postN = k === 0 ? [3, 7, 0][si] : si === 0 ? 7 : si === 1 ? 4 : k % 3 === 0 ? 0 : 7
      rs.forEach((r, i) => daily_checks.push({ id: uid(), date, member_id: s.id, routine_id: r.id, done: i < doneN, note: null }))
      for (let p = 0; p < postN; p++) {
        const g = groups[(p + si) % groups.length]
        seeding_posts.push({ id: uid(), date, member_id: s.id, url: `https://facebook.com/groups/demo/posts/${k}${si}${p}`, group_id: g.id, group_name: g.name, kind: p < 2 ? 'post' : 'comment', question: p < 2 ? null : ['Hỏi nên ôn Speaking Part 4 thế nào', 'Hỏi tài liệu Writing', 'Than nghe Part 2 hay sai', 'Hỏi lịch thi tháng sau', 'Hỏi key đề Reading'][p % 5], target_id: null, idea_id: null, created_at: new Date(Date.now() - k * 864e5 - p * 36e5).toISOString() })
      }
      if (k > 0 && doneN) day_notes.push({ id: uid(), date, member_id: s.id, note: 'Hôm nay group Aptis ESOL tương tác tốt.' })
    })
  }
  extra_tasks.push({ id: uid(), date: today, member_id: staff[0].id, title: 'Soạn bài tổng hợp đề Speaking tuần này', done: false })
  const asks = [
    ['Speaking', 'ad ơi speaking part 4 e toàn bí ý ko nói đủ 2p thì có bị trừ nhiều k ạ', 'zalo', '29/10 21:14', 3, 'Không bị trừ nhiều đâu em, quan trọng là nói đúng ý và có ví dụ. Em cứ nói theo khung: quan điểm → lý do → ví dụ → kết, tập bấm giờ 2 phút mỗi ngày là quen.'],
    ['Gói Pro', 'mua goi pro r ma van chua dung dc de thi thu, [...] kiem tra giup e voi', 'zalo', '29/10 22:40', 1, 'Em tải lại trang giúp anh nha, nếu vẫn chưa được thì gửi anh ảnh chụp màn hình mục Tài khoản, anh kiểm tra ngay.'],
    ['Lịch thi', 'Cho em hỏi thi aptis ở HN tháng 11 đăng kí ở đâu, bao lâu có điểm ạ', 'zalo', '29/10 19:05', 2, 'Ở HN em đăng ký qua Hội đồng Anh hoặc các điểm thi liên kết nhé. Thường 2–5 ngày làm việc là có điểm.'],
    ['Listening', 'sao e nghe đc keyword mà vẫn chọn sai hoài vậy ad', 'zalo', '30/10 07:52', 1, 'Vì đề hay gài từ phủ định với đổi ý ở cuối câu đó em. Nghe hết câu rồi mới chọn, đừng chọn ngay khi nghe thấy keyword.'],
    ['Writing', 'writing part 4 email trang trọng mở đầu sao cho đúng ạ, e hay viết dear friend', 'zalo', '30/10 06:31', 1, 'Email trang trọng thì mở bằng Dear Sir/Madam hoặc Dear Mr/Ms + họ nhé em, Dear friend chỉ dùng cho email thân mật thôi.'],
    // Câu hỏi dài, trả lời ngắn: để thử nút Xem hết trên điện thoại (câu hỏi bị cắt mà trả lời không)
    ['Key/đề', 'Ad ơi cho e hỏi phần ôn đề Writing part 4 e thấy có nhiều đề quá mà e chỉ còn 1 tuần nữa là thi, e tính chỉ ôn mấy đề có nhãn ưu tiên thôi được không ạ hay phải ôn hết tất cả các đề trong mục đó thì mới chắc ạ', 'zalo', '30/10 08:10', 1, 'Ôn đề có nhãn ưu tiên trước nha b'],
  ]
  // Kho ý tưởng chung: ~40 câu (lặp lại mẫu), 2 câu đang có người đăng
  const seed_ideas = Array.from({ length: 40 }, (_, i) => {
    const [topic, question, src, at, n, ans] = asks[i % asks.length]
    const q = i < asks.length ? question : `${question} (${Math.floor(i / asks.length) + 1})`
    return { id: uid(), date: today, topic, question: q, angle: 'meta:' + JSON.stringify({ src, at, n, ans }), gift_doc: null, assigned_to: null,
      taken_by: i === 0 ? staff[0].id : i === 1 ? staff[1].id : null, taken_at: i <= 1 ? new Date().toISOString() : null, skipped_by: null, skipped_at: null,
      created_at: new Date(Date.now() - (40 - i) * 60000).toISOString() }
  })
  const team_reports = [
    { id: uid(), date: today, member_id: null, text: 'Hôm qua: Thành viên 1 đủ việc 3/3, seeding 5/5. Thành viên 2 việc 2/3, seeding 3/5 (thiếu 2). Thành viên 3 chưa ghi gì.\nTrung bình 7 ngày: 4,1 bài/người/ngày.', created_at: new Date().toISOString() },
    { id: uid(), date: today, member_id: staff[1].id, text: 'Hôm qua bạn làm 2/3 việc, seeding 3/5. Hôm nay nhớ bù 2 bài nhé.', created_at: new Date().toISOString() },
  ]
  // Bot đã chấm các bài trước hôm nay
  const seeding_reviews = []
  const goods = ['Câu mở nêu đúng nỗi lo của người hỏi', 'Trả lời đúng trọng tâm, có ví dụ cụ thể', 'Có tặng tài liệu kèm, nhiều người xin']
  const improves = ['Đoạn đầu hơi dài, nên vào ý chính trong 2 dòng đầu', 'Thiếu ví dụ minh hoạ', 'Link đặt ngay câu đầu dễ bị coi là spam']
  const suggs = ['Mở bằng câu hỏi: “Bạn nào thi Speaking cũng bí ý ở Part 4?”', 'Thêm 1 ví dụ câu trả lời mẫu ngắn', 'Để link ở comment đầu thay vì trong bài']
  seeding_posts.filter((p) => p.date < today).forEach((p, i) => {
    const removed = i % 17 === 5
    const hidden = !removed && p.kind === 'comment' && i % 29 === 3
    const flags = i % 23 === 7 ? ['spam_link'] : i % 41 === 11 ? ['sai_group'] : []
    seeding_reviews.push({
      id: uid(), post_id: p.id, checked_at: addDays(p.date, 1) + 'T01:30:00.000Z',
      status: removed ? 'removed' : hidden ? 'hidden' : 'live',
      reactions: removed ? null : (i * 7) % 40 + 2, comments: removed ? null : (i * 3) % 15, shares: removed ? null : i % 4,
      asker_replied: p.kind === 'comment' && !removed ? i % 3 !== 0 : null,
      score: removed ? 1 : flags.length ? 2 : (i % 4) + 2,
      good: removed ? null : goods[i % 3], improve: improves[i % 3], suggestion: suggs[i % 3], rule_flags: flags,
    })
  })
  const yday = addDays(today, -1)
  const member_feedback = staff.map((s, si) => ({ id: uid(), date: yday, member_id: s.id, text: [
    'Hôm qua 5/5 bài đều còn sống, trung bình 3,8 điểm. Bài Speaking Part 4 hút nhất (28 tương tác). Thử viết câu mở ngắn hơn ở các bài comment.',
    'Hôm qua 3/5 bài, 1 bài bị admin group gỡ vì để link ngay đầu bài. Lần sau để link ở comment đầu nhé.',
    'Hôm qua chưa có bài nào để chấm.',
  ][si] }))
  // Cơ hội seeding bot tìm lúc 17h hôm qua + hôm nay
  const tq = [
    ['Bạn hỏi thi Aptis ESOL cần bao nhiêu điểm Speaking để đạt B1', 'Giải thích thang điểm + mẹo Part 4'],
    ['Bạn than nghe Listening Part 2 toàn chọn sai dù nghe được từ khoá', 'Nói về bẫy từ đồng nghĩa, kèm 1 ví dụ'],
    ['Mọi người ơi cho em hỏi, em còn 3 tuần nữa là thi Aptis mà mới ôn được Reading với Listening, Speaking với Writing thì gần như chưa đụng tới. Nên tự ôn tiếp hay đăng ký lớp cấp tốc ạ? Ai có kinh nghiệm chỉ em với', 'Gợi ý lộ trình 3 tuần, không quảng cáo lộ'],
    ['Bạn hỏi xin key đề Reading tháng này', 'Chia sẻ dạng bài hay gặp, nhắc không có key chính thức'],
    ['Bạn hỏi Writing Part 4 viết email trang trọng mở đầu thế nào', '3 câu mở mẫu + lỗi hay gặp'],
  ]
  const seed_targets = tq.map(([question, angle], i) => ({
    id: uid(), date: addDays(today, i === 3 ? -3 : i < 2 || i === 4 ? -1 : 0), url: `https://facebook.com/groups/demo/posts/t${i}`,
    group_id: groups[i % 4].id, group_name: ['Key Aptis miễn phí - update liên tục', 'Hội review đề Aptis có tâm'][i % 2], question, angle, assigned_to: staff[i % 3].id,
    status: i === 0 ? 'commented' : i === 1 ? 'skipped' : i === 2 ? 'taken' : 'new', taken_by: i <= 2 ? staff[i % 3].id : null,
    taken_at: null, post_id: null, created_at: new Date().toISOString(),
  }))
  const market_reports = [
    { id: uid(), date: today, created_at: new Date().toISOString(), summary: 'Aptisweb.vn đăng dự đoán đề mỗi tối và đẩy mạnh "check cmt". Pre Aptis chạy ưu đãi khoá B2 tháng 11. Aptis SV giảm giá khoá cam kết còn 1tr4.',
      competitors: [
        { name: 'Aptisweb.vn', url: 'https://www.facebook.com/', posts: 6, highlights: ['Đăng dự đoán đề thi mỗi tối 19h–20h', 'Bài "Đề Art Club đổi mới" hút 120 cảm xúc'], events: ['Mini game tặng tài khoản 1 tháng (hết 10/11)'], engagement: '40–80 cảm xúc/bài' },
        { name: 'Pre Aptis – Thầy Việt Anh', url: 'https://www.facebook.com/', posts: 3, highlights: ['Nhiều comment ẩn danh giới thiệu trong các group', 'Bài chữa Speaking B2 dạng video'], events: ['Giảm 20% khoá B2 tới 15/11'], engagement: '20–30 cảm xúc/bài' },
        { name: 'Aptis SV – Thầy Quốc Anh', url: 'https://www.facebook.com/', posts: 4, highlights: ['Chữa Speaking hằng ngày', 'Khoá cam kết B1–B2–C từ 1tr4'], events: [], engagement: '10–20 cảm xúc/bài' },
      ],
      suggestions: ['Đăng dự đoán đề trước 19h để ra trước Aptisweb', 'Làm 1 bài chữa Speaking dạng video ngắn'] },
    { id: uid(), date: addDays(today, -1), created_at: new Date().toISOString(), summary: 'Aptisweb.vn ra bộ đề Travel Club mới. Pre Aptis tăng tần suất đăng lên 4 bài/ngày.', competitors: [], suggestions: [] },
  ]
  // Affiliate: mỗi bạn 1 mã, vài đơn tháng này và tháng trước (số tiền giả)
  const ym = (d) => d.slice(0, 7)
  const prevMonthDay = addDays(today.slice(0, 8) + '01', -3)
  const affiliate_codes = staff.map((m, i) => ({ code: ['KT-DEMO1', 'KT-DEMO2', 'KT-DEMO3'][i], member_id: m.id, active: true }))
  const plans = [['month', 199000], ['quarter', 449000], ['week', 79000], ['half_year', 799000]]
  const affiliate_orders = [[0, today, 0], [0, today, 1], [1, today, 2], [0, prevMonthDay, 3], [2, prevMonthDay, 0]].map(([si, d, pi], i) => {
    const amount = Math.round(plans[pi][1] * 0.9)
    return { payment_id: uid(), code: affiliate_codes[si].code, member_id: staff[si].id, paid_at: d + 'T0' + (i + 1) + ':15:00+07:00', month: ym(d), plan_key: plans[pi][0], amount_vnd: amount, commission_vnd: Math.round(amount * 0.1) }
  })
  const affiliate_payouts = [{ member_id: staff[0].id, month: ym(prevMonthDay), paid: true, paid_at: new Date().toISOString() }]
  // Lịch đi làm: chỉ Thành viên 1 phải điền, đã nộp tuần này
  staff[0].fills_schedule = true
  const wd = new Date(today + 'T00:00:00Z').getUTCDay()
  const mon = addDays(today, wd === 0 ? -6 : 1 - wd)
  const work_schedules = [{ member_id: staff[0].id, week_start: mon, submitted_at: new Date().toISOString(),
    days: Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [addDays(mon, k), k % 2 ? ['sang'] : ['sang', 'chieu']])) }]
  // Kho bài Threads EPIX: 60 bài (hôm qua 12, hôm nay 48), hôm qua đăng 12, hôm nay đăng 5
  const loai = ['meo', 'do-cau', 'tu-vung', 'hoi', 'web']
  const threads_kho_bai = Array.from({ length: 60 }, (_, i) => {
    const ng = i < 12 ? addDays(today, -1) : today, stt = i < 12 ? i + 1 : i - 11
    const ma = `C-${ng.replace(/-/g, '')}-${String(stt).padStart(2, '0')}`
    return { ma, kenh: 'epix', ngay_goi_y: ng, stt: 300 + i, loai: loai[i % 5], chu: `Mẹo TOEIC Part ${(i % 7) + 1}: đọc câu hỏi trước khi nghe, gạch từ khoá rồi mới chọn đáp án.\n\nBạn hay sai ở part nào nhất?`, binh_luan_dau: i % 3 ? null : 'Đề luyện miễn phí ở web EPIX, link trong bio nha', anh: ma + '.png' }
  })
  const threads_kho_dang = [...threads_kho_bai.slice(0, 10), ...threads_kho_bai.slice(10, 15)].map((b, i) => ({ ma: b.ma, member_id: staff[1].id, luc: new Date(Date.now() - (i < 10 ? 864e5 : 0) - i * 6e5).toISOString(), link: i % 2 ? null : 'https://www.threads.com/@demo/post/DEMO' + i + 'xyz' }))
  // Hàng An, Châu, Quyên (ThreadsDoi): thêm vài câu rep, và gắn sẵn dữ liệu nối bảng vì bản demo không biết nối
  threads_kho_bai.push(...[0, 1, 2, 3].map((i) => ({ ma: 'R-DEMOrep' + i, kenh: 'epix', stt: 300 + i, loai: 'rep', chu: 'Part 2 nghe chép từng câu nha b, câu sai ghi lại vì sao bị lừa. B thử epixtoeic.vn xem, có luyện riêng Part 2 á.', nguon: 'https://www.threads.com/@demo/post/DEMOrep' + i, tac_gia_goc: 'demo.hoctoeic', binh_luan_cheo: [{ trich: 'mng có cách nào lên p2 nhanh không ạ', dang_luc: '31/12 09:03' }] })))
  threads_kho_bai.forEach((b) => { b.tao_luc = new Date().toISOString(); b.threads_kho_dang = threads_kho_dang.find((d) => d.ma === b.ma) ? {} : null })
  threads_kho_dang.forEach((d) => { d['threads_kho_bai.kenh'] = 'epix'; d.threads_kho_bai = threads_kho_bai.find((b) => b.ma === d.ma) })
  // KPI EPIX: số web từ 3 ngày trước, group Zalo/FB nhập 2 ngày
  const epix_kpi_ngay = [-3, -2, -1, 0].map((k, i) => ({ d: addDays(today, k), truy_cap: [1450, 1720, 2010, 860][i], user_moi: [210, 260, 305, 120][i], cap_nhat: new Date().toISOString() }))
  const epix_group_ngay = [[-1, 'zalo', 412], [-1, 'fb', 530], [0, 'zalo', 431]].map(([k, kenh, so_tv]) => ({ d: addDays(today, k), kenh, so_tv, member_id: null, luc: new Date().toISOString() }))
  return { epix_kpi_ngay, epix_group_ngay, threads_kho_bai, threads_kho_dang, work_schedules, affiliate_codes, affiliate_orders, affiliate_payouts, market_reports, seed_targets, members, routines, seed_groups: groups, daily_checks, seeding_posts, extra_tasks, day_notes, seed_ideas, team_reports, seeding_reviews, member_feedback }
}

const db = seed()
let session = null
const listeners = new Set()

class Query {
  constructor(table) { this.t = table; this.filters = []; this.orders = []; this.op = 'select'; this.payload = null; this._one = false }
  select() { return this }
  eq(c, v) { this.filters.push((r) => r[c] === v); return this }
  neq(c, v) { this.filters.push((r) => r[c] !== v); return this }
  lt(c, v) { this.filters.push((r) => r[c] < v); return this }
  gte(c, v) { this.filters.push((r) => r[c] >= v); return this }
  lte(c, v) { this.filters.push((r) => r[c] <= v); return this }
  in(c, vs) { this.filters.push((r) => vs.includes(r[c])); return this }
  is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this }
  ilike(c, v) { this.filters.push((r) => (r[c] || '').toLowerCase() === v.toLowerCase()); return this }
  order(c, o = {}) { this.orders.push([c, o.ascending !== false]); return this }
  like(c, v) { const re = new RegExp('^' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$'); this.filters.push((r) => re.test(r[c] || '')); return this }
  limit() { return this }
  range(a, b) { this._r = [a, b]; return this }
  insert(p) { this.op = 'insert'; this.payload = p; return this }
  update(p) { this.op = 'update'; this.payload = p; return this }
  upsert(p, o = {}) { this.op = 'upsert'; this.payload = p; this.conflict = (o.onConflict || 'id').split(','); return this }
  delete() { this.op = 'delete'; return this }
  single() { this._one = true; return this }
  maybeSingle() { this._one = true; return this }
  then(res, rej) { return Promise.resolve().then(() => this.run()).then(res, rej) }
  run() {
    const rows = db[this.t] || (db[this.t] = [])
    const match = (r) => this.filters.every((f) => f(r))
    let out
    if (this.op === 'select') {
      out = rows.filter(match)
      for (const [c, asc] of [...this.orders].reverse()) out = [...out].sort((a, b) => ((a[c] ?? '') > (b[c] ?? '') ? 1 : (a[c] ?? '') < (b[c] ?? '') ? -1 : 0) * (asc ? 1 : -1))
    } else if (this.op === 'insert') {
      out = [].concat(this.payload).map((p) => ({ id: uid(), created_at: new Date().toISOString(), ...(this.t === 'threads_kho_dang' ? { luc: new Date().toISOString() } : {}), ...p }))
      rows.push(...out)
      if (this.t === 'threads_kho_dang') out.forEach((d) => { const b = db.threads_kho_bai.find((x) => x.ma === d.ma); if (b) { b.threads_kho_dang = {}; d.threads_kho_bai = b; d['threads_kho_bai.kenh'] = b.kenh } })
      if (this.t === 'threads_seed_done') out.forEach((d) => { d.done_at = new Date().toISOString() })
    } else if (this.op === 'update') {
      out = rows.filter(match)
      out.forEach((r) => Object.assign(r, this.payload))
    } else if (this.op === 'upsert') {
      out = [].concat(this.payload).map((p) => {
        const ex = rows.find((r) => this.conflict.every((c) => (r[c] ?? null) === (p[c] ?? null)))
        if (ex) return Object.assign(ex, p)
        const n = { id: uid(), ...p }
        rows.push(n)
        return n
      })
    } else if (this.op === 'delete') {
      out = rows.filter(match)
      db[this.t] = rows.filter((r) => !match(r))
      if (this.t === 'threads_kho_dang') out.forEach((d) => { const b = db.threads_kho_bai.find((x) => x.ma === d.ma); if (b) b.threads_kho_dang = null })
    }
    if (this._r) out = out.slice(this._r[0], this._r[1] + 1)
    out = out.map((r) => ({ ...r }))
    if (this._one) return { data: out[0] ?? null, error: null }
    return { data: out, error: null }
  }
}
function me() { return db.members.find((m) => m.login_email === session?.user.email) }

const demoImg = (p) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#ffe3d6"/><text x="200" y="250" font-size="26" text-anchor="middle" fill="#a23">${p}</text></svg>`)
export const demoClient = {
  from: (t) => new Query(t),
  storage: { from: () => ({
    async createSignedUrls(ps) { return { data: ps.map((p) => ({ path: p, signedUrl: demoImg(p) })), error: null } },
    async createSignedUrl(p) { return { data: { signedUrl: demoImg(p) }, error: null } },
  }) },
  async rpc(fn, { p_idea } = {}) {
    const idea = db.seed_ideas.find((i) => i.id === p_idea)
    const m = me()
    if (fn === 'take_idea') { if (!idea || idea.taken_by) return { data: false, error: null }; idea.taken_by = m.id; idea.taken_at = new Date().toISOString(); return { data: true, error: null } }
    const t = db.seed_targets.find((x) => x.id === arguments[1].p_target)
    if (fn === 'take_target') { if (!t || t.status !== 'new') return { data: false, error: null }; Object.assign(t, { status: 'taken', taken_by: m.id }); return { data: true, error: null } }
    if (fn === 'set_target_status') {
      const st = arguments[1].p_status
      const restore = t?.status === 'skipped' && st === 'new'
      if (!t || (!restore && (!['new', 'taken'].includes(t.status) || (t.taken_by && t.taken_by !== m.id && m.role !== 'admin')))) return { data: false, error: null }
      Object.assign(t, { status: st, taken_by: st === 'new' ? null : t.taken_by || m.id }); return { data: true, error: null }
    }
    if (fn === 'complete_target') {
      if (!t || t.status === 'commented' || t.status === 'skipped' || (t.taken_by && t.taken_by !== m.id)) return { data: null, error: { message: 'Cơ hội này đã có người khác nhận' } }
      const post = { id: uid(), date: today, member_id: m.id, url: arguments[1].p_url, group_id: t.group_id, group_name: t.group_name, kind: 'comment', question: t.question, target_id: t.id, idea_id: null, created_at: new Date().toISOString() }
      db.seeding_posts.push(post); Object.assign(t, { status: 'commented', taken_by: m.id, post_id: post.id }); return { data: post.id, error: null }
    }
    if (fn === 'skip_idea') { if (!idea || idea.taken_by || idea.skipped_at) return { data: false, error: null }; Object.assign(idea, { skipped_by: m.id, skipped_at: new Date().toISOString() }); return { data: true, error: null } }
    if (fn === 'answer_target') {
      const txt = (arguments[1].p_text || '').trim()
      if (txt.length < 5) return { data: null, error: { message: 'Dán câu bạn đã comment (ít nhất 5 ký tự)' } }
      if (!t || t.status === 'commented' || t.status === 'skipped' || (t.taken_by && t.taken_by !== m.id)) return { data: null, error: { message: 'Bài này đã có người khác nhận' } }
      const post = { id: uid(), date: today, member_id: m.id, url: t.url, group_id: t.group_id, group_name: t.group_name, kind: 'comment', question: t.question, target_id: t.id, idea_id: null, created_at: new Date().toISOString() }
      db.seeding_posts.push(post); Object.assign(t, { status: 'commented', taken_by: m.id, post_id: post.id, comment_text: txt }); return { data: post.id, error: null }
    }
    if (fn === 'release_idea') { if (!idea || (idea.taken_by !== m.id && m.role !== 'admin')) return { data: false, error: null }; idea.taken_by = null; return { data: true, error: null } }
    return { data: null, error: { message: 'rpc không có trong demo' } }
  },
  auth: {
    async signInWithPassword({ email }) {
      if (!db.members.some((m) => m.login_email === email)) return { data: null, error: { message: 'Invalid login credentials' } }
      session = { user: { email } }
      listeners.forEach((cb) => cb('SIGNED_IN', session))
      return { data: { session }, error: null }
    },
    async signOut() { session = null; listeners.forEach((cb) => cb('SIGNED_OUT', null)); return { error: null } },
    async getSession() { return { data: { session } } },
    async updateUser() { return { error: { message: 'Demo không đổi mật khẩu' } } },
    onAuthStateChange(cb) { listeners.add(cb); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } } },
  },
}
