#!/usr/bin/env node
// Script cho lịch tự động (bot 8h sáng) đọc/ghi dashboard.
// Đăng nhập bằng tài khoản role 'bot'. Mật khẩu lấy từ macOS Keychain, KHÔNG nằm trong file/repo/log.
//
//   node scripts/bot.mjs check                  # thử đăng nhập, in tên + role
//   node scripts/bot.mjs yesterday [YYYY-MM-DD] # in JSON dữ liệu hôm qua của từng người + TB 7 ngày + chủ đề 3 ngày gần
//   node scripts/bot.mjs report --text "..." [--member "Thành viên 1"] [--date YYYY-MM-DD]
//   node scripts/bot.mjs report --file report.json   # [{ "member": null|"Tên", "text": "..." }, ...]
//   node scripts/bot.mjs ideas --file ideas.json     # [{ "topic","question","answer","source":"zalo|web","asked_at","times" }, ...] hỏi + đáp nguyên văn; thêm --replace để thay thẻ chưa ai nhận
//   node scripts/bot.mjs to-review [YYYY-MM-DD] [--kind post|comment] [--all] [--days 3]  # bài/comment chưa chấm: hôm qua + bù 3 ngày trước (mỗi bài có "date" riêng)
//   node scripts/bot.mjs reviews --file reviews.json     # ghi kết quả chấm + nhận xét tổng (xem scripts/examples/)
//   node scripts/bot.mjs targets --file targets.json     # ghi "Cơ hội seeding" (bài người khác đáng vào comment)
//   node scripts/bot.mjs kho-build                    # gom hỏi đáp Zalo nguyên văn vào kho trên máy (JSON + CSV)
//   node scripts/bot.mjs kho-fill [--min 60]          # nạp hết kho hỏi đáp lên dashboard (kho ý tưởng chung, web hiện 30 câu)
//   node scripts/bot.mjs affiliate --file aff.json     # đơn affiliate đã trả tiền (SELECT bên web Kỳ Tích): [{id,voucher_code,plan_key,amount_vnd,paid_at}]
//   node scripts/bot.mjs review-moi [--hours 48|--since ISO]     # review đề Muse đẩy lên (bảng group_reviews), JSON
//   node scripts/bot.mjs lang-nghe-moi [--hours 24|--since ISO]  # lắng nghe Muse đẩy lên (bảng group_listening, chỉ bot + Thiện đọc), JSON
//   node scripts/bot.mjs nguon [--date YYYY-MM-DD]    # CHỈ ĐỌC: so nguồn bot / Muse trong ngày (bài cần trả lời, review, lắng nghe, lần Muse gọi)
//   node scripts/bot.mjs day-review --file x.json | day-lang-nghe --file x.json | threads-rieng --file x.json   # ghi thay Muse (31/12): review đề, lắng nghe, bài + câu rep Threads EPIX của Thiện. File là mảng mục theo đúng trường của cổng Muse; tự cắt lô 50; cần SQL 035. Cổng chưa mở thì in "CHƯA MỞ CỔNG", file vẫn giữ để nạp sau
//   node scripts/bot.mjs threads-doi --file x.json [--thu] | threads-doi-co [--days 14]   # hàng Threads EPIX của An, Châu, Quyên (31/12): nạp bài đăng + câu rep, tự chia đều; xem mỗi người còn bao nhiêu, đã dùng nguồn nào. --thu chỉ kiểm, không ghi
//   node scripts/bot.mjs threads-rieng-co [--days 7]  # CHỈ ĐỌC: mã bài Threads đã soạn câu rep, link nguồn và ảnh của bài đã nạp, để không soạn trùng
//   node scripts/bot.mjs market --file market.json      # báo cáo đối thủ cho cả team (xem scripts/examples/market.example.json)
//   node scripts/bot.mjs target-url --file urls.json    # thay link tạm group#… bằng link bài thật: [{ "from", "to" }]
//   node scripts/bot.mjs target-text --file texts.json  # sửa nội dung bài đã có: [{ "url", "question" }]
//   node scripts/bot.mjs groups                          # danh sách group Facebook đang dùng (JSON)
//   node scripts/bot.mjs run-start morning|evening|scan  # in DONE / BUSY / GO (GO = giữ khóa, bắt đầu làm)
//   node scripts/bot.mjs run-done  morning|evening|scan  # đánh dấu đã xong (scan: xong khung giờ hiện tại), nhả khóa
//   node scripts/bot.mjs run-fail  morning|evening|scan  # nhả khóa để lần thử sau (10 phút) chạy lại
//   node scripts/bot.mjs bv-get [tasks|ideas|focus|reports|days|meta] [--id ID]  # Bàn việc của Thiện: in JSON [{col,id,data}]
//   node scripts/bot.mjs bv-put --file x.json [--merge]  # ghi Bàn việc: [{col,id,data}] (hoặc file xuất {tasks:[{id,data}],...}); --merge = chỉ đè các trường gửi lên
//   node scripts/bot.mjs bv-del --col tasks --id ID [--id ID2]  # xoá hẳn bản ghi Bàn việc (luật dọn việc xong quá 14 ngày)
//   node scripts/bot.mjs chia-lai [--apply] [--deu]  # chia lại bài cần trả lời chưa ai nhận theo tỉ lệ ở tab Cài đặt (ô cmt/ngày); không --apply = chỉ xem
//   node scripts/bot.mjs tien-do [--chot]  # in tin tiến độ seeding hôm nay của từng người (cho Telegram 10h/16h/21h); --chot thêm dòng chốt ngày
//   node scripts/bot.mjs threads-day [--date YYYY-MM-DD] [--dir PATH]  # đẩy báo cáo đăng Threads (file bao-cao/<ngày>.json) lên mục Threads; mặc định hôm nay + hôm qua, file không đổi thì bỏ qua; xoá bình luận người xem ở các ngày cũ hơn 7 ngày
//   node scripts/bot.mjs threads-kho [--kenh kytich] [--file PATH] [--dry]  # nạp kho bài Threads EPIX (mặc định) hoặc Kỳ Tích của An (--kenh kytich, mã bài phải bắt đầu KT-) (kho-bai.json + thư mục ảnh cạnh nó) lên tab Threads; upsert theo "ma", chạy lại an toàn, không đụng trạng thái "đã đăng"; ảnh đã có cùng dung lượng thì bỏ qua
//   node scripts/bot.mjs epix-kpi --json '[{"d":"2026-11-26","truy_cap":187,"user_moi":5}]'  # ghi số web EPIX theo ngày (khối KPI EPIX ở Cả đội); upsert theo ngày, chạy lại an toàn
//   node scripts/bot.mjs muse-loi [--all] | --giao ID[,ID] | --xong ID | --bo ID [--note "..."]  # hàng chờ báo lỗi web Muse ghi (bảng muse_bao_loi): mặc định in JSON các lỗi 'moi'; --giao khi đã giao phiên 01
//   Bàn việc chỉ Thiện và bot đọc/ghi được (RLS). Dữ liệu có số tài chính: không in ra log chung, không đưa lên git.
//   scan = quét group giữa ngày, mỗi khung 1 lần: 8h (08–10:59), 11h, 14h, 20h (20–23:59); 17h là lượt evening.
//   Mọi lượt dùng chung Facebook nên không chạy chồng nhau. scan in "GO since=<ISO>" = lần đọc group gần nhất.
//
// Cấu hình: đọc VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_LOGIN_DOMAIN từ .env.local (hoặc biến môi trường).
// BOT_EMAIL mặc định bot@<domain>. Keychain service: kytich-dashboard-bot (account = BOT_EMAIL).
import { createClient } from '@supabase/supabase-js'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, existsSync, writeFileSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildKho, pickFromKho, normQ, KHO_FILE } from './kho.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const KEYCHAIN_SERVICE = 'kytich-dashboard-bot'

function loadEnv() {
  const env = { ...process.env }
  for (const f of ['.env', '.env.local']) {
    const p = join(ROOT, f)
    if (!existsSync(p)) continue
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  }
  return env
}

function die(msg) { console.error('LỖI: ' + msg); process.exit(1) }

const env = loadEnv()
const URL = env.VITE_SUPABASE_URL
const KEY = env.VITE_SUPABASE_ANON_KEY
const DOMAIN = env.VITE_LOGIN_DOMAIN || 'aptiskytich.vn'
const BOT_EMAIL = (env.BOT_EMAIL || `bot@${DOMAIN}`).toLowerCase()

function keychainPassword() {
  try {
    return execFileSync('security', ['find-generic-password', '-s', KEYCHAIN_SERVICE, '-a', BOT_EMAIL, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    die(`Không thấy mật khẩu bot trong Keychain (service "${KEYCHAIN_SERVICE}", account "${BOT_EMAIL}"). Xem README mục "Lưu mật khẩu bot".`)
  }
}

const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

function args(argv) {
  const o = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2), v = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i]
      o[k] = k in o ? [].concat(o[k], v) : v // lặp lại khoá (vd nhiều --id) thì gom thành mảng
    }
    else o._.push(argv[i])
  }
  return o
}

async function main() {
  const a = args(process.argv.slice(2))
  const cmd = a._[0]
  // ---- Trạng thái chạy của lịch tự động (lưu trên máy, không cần đăng nhập) ----
  if (cmd?.startsWith('run-')) {
    const job = a._[1]
    if (!['morning', 'evening', 'scan'].includes(job)) die('Cần morning, evening hoặc scan')
    const dir = join(homedir(), 'Library', 'Application Support', 'kytich-bot')
    mkdirSync(dir, { recursive: true })
    const today = vnToday()
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
    // Khung quét giữa ngày: 8h, 11h, 14h, 20h (17h do lượt evening làm đầy đủ)
    const slot = job !== 'scan' ? '' : hour >= 20 ? '20' : hour >= 17 ? null : hour >= 14 ? '14' : hour >= 11 ? '11' : hour >= 8 ? '08' : null
    const done = join(dir, job === 'scan' ? `scan-${today}-${slot}.done` : `${job}-${today}.done`)
    const lock = join(dir, `${job}.lock`)
    const lastScan = join(dir, 'last-scan.txt') // lần đọc group gần nhất (scan hoặc evening)
    const LOCK_MAX_MIN = 60 // lần chạy treo quá 60 phút thì coi như đã chết, cho chạy lại
    const fresh = (f) => existsSync(f) && (Date.now() - statSync(f).mtimeMs) / 60000 < LOCK_MAX_MIN
    if (cmd === 'run-start') {
      if (job === 'scan' && slot === null) return console.log('DONE')
      if (existsSync(done)) return console.log('DONE')
      if (fresh(lock)) return console.log('BUSY')
      // Các lượt đều dùng Facebook trên cùng Chrome: lượt khác đang chạy thì chờ
      if (['morning', 'evening', 'scan'].some((j) => j !== job && fresh(join(dir, `${j}.lock`)))) return console.log('BUSY')
      if (job === 'scan' && slot === '20') {
        // Khung 20h: lượt 17h chưa xong thì để nó làm trước; vừa xong sau 19h thì khỏi quét lại
        const ev = join(dir, `evening-${today}.done`)
        if (!existsSync(ev)) return console.log('BUSY')
        const evHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' }).format(statSync(ev).mtime))
        if (evHour >= 19) { writeFileSync(done, 'skip: evening vừa chạy'); return console.log('DONE') }
      }
      writeFileSync(lock, new Date().toISOString() + (slot ? ' ' + slot : ''))
      if (job === 'scan') return console.log('GO since=' + (existsSync(lastScan) ? readFileSync(lastScan, 'utf8').trim() : new Date(Date.now() - 24 * 3600e3).toISOString()))
      return console.log('GO')
    }
    if (cmd === 'run-done') {
      // Khoá ghi "<ISO lúc bắt đầu> <khung>": lượt bắt đầu 10:55 xong 11:05 phải đánh dấu khung 08h,
      // không được đánh dấu nhầm khung 11h (làm mất lượt 11h)
      const [startedAt, startSlot] = (existsSync(lock) ? readFileSync(lock, 'utf8').trim() : '').split(' ')
      const s = job === 'scan' ? startSlot || slot : slot
      if (job === 'scan' && !s) die('Ngoài khung quét')
      if (job !== 'morning') writeFileSync(lastScan, startedAt || new Date().toISOString())
      writeFileSync(job === 'scan' ? join(dir, `scan-${today}-${s}.done`) : done, new Date().toISOString()); rmSync(lock, { force: true })
      return console.log('OK: đã đánh dấu xong ' + job + (s ? ' khung ' + s + 'h' : ''))
    }
    if (cmd === 'run-fail') { rmSync(lock, { force: true }); return console.log('OK: đã nhả khóa ' + job) }
    die('Lệnh không hợp lệ: ' + cmd)
  }
  // ---- Kho hỏi đáp Zalo (trên máy, không cần đăng nhập) ----
  if (cmd === 'kho-build') {
    const kho = buildKho()
    const by = {}; kho.forEach((k) => { by[k.topic] = (by[k.topic] || 0) + 1 })
    return console.log(`OK: kho có ${kho.length} câu hỏi + trả lời (${Object.entries(by).map(([t, n]) => t + ' ' + n).join(', ')}) → ${KHO_FILE}`)
  }
  if (!cmd || cmd === 'help') { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 39).join('\n')); return }

  if (!URL || !KEY) die('Thiếu VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY trong .env.local')
  const sb = createClient(URL, KEY, { auth: { persistSession: false } })
  const { error: authErr } = await sb.auth.signInWithPassword({ email: BOT_EMAIL, password: keychainPassword() })
  if (authErr) die('Đăng nhập bot thất bại: ' + authErr.message)

  const q = async (p) => { const { data, error } = await p; if (error) die(error.message); return data }
  const members = await q(sb.from('members').select('*').order('sort_order'))
  // 02/12 Thiện chốt: chỉ seeding ở group Hội review đề; group Key Aptis miễn phí không lấy bài cần trả lời nữa (vẫn đọc cho review đề, lắng nghe)
  const SEED_GROUPS = ['Hội review đề Aptis có tâm'], SEED_FROM = '2026-11-05'
  // Người nhận bài cần trả lời: nhân viên đang làm, có tỉ lệ > 0, không tính tài khoản mẫu "Thành viên N".
  // load = số bài đang mở của từng người: bài mới đang giao cho họ + bài họ đã nhận nhưng chưa xong
  const openLoad = async () => {
    const staff = members.filter((m) => m.active && m.role === 'staff' && (m.comment_quota ?? 0) > 0 && !/^Thành viên \d/.test(m.name))
    const load = Object.fromEntries(staff.map((m) => [m.id, 0]))
    // Chỉ tính bài hiện ở mục "Bài cần trả lời" trên dashboard: 2 group seeding, từ 05/11 (giống Today.jsx)
    const open = (await q(sb.from('seed_targets').select('id,date,group_name,status,assigned_to,taken_by').in('status', ['new', 'taken'])))
      .filter((t) => SEED_GROUPS.includes(t.group_name) && t.date >= SEED_FROM)
    for (const t of open) {
      const who = t.status === 'taken' ? t.taken_by : t.assigned_to
      if (who in load) load[who]++
    }
    return { staff, load, open }
  }
  const me = members.find((m) => m.login_email === BOT_EMAIL)
  if (!me || me.role !== 'bot' || !me.active) die(`${BOT_EMAIL} chưa có trong bảng members với role 'bot'.`)
  const byName = (name) => {
    if (!name) return null
    const m = members.find((x) => x.name.toLowerCase() === String(name).toLowerCase() || x.id === name)
    if (!m) die(`Không tìm thấy thành viên "${name}"`)
    return m.id
  }

  if (cmd === 'threads-kho') {
    // Chỉ đọc file kho bài, không sửa gì trong thư mục đó. Trạng thái đã đăng nằm ở bảng khác nên upsert không làm mất.
    // 02/12 (SQL 027): 2 kênh. kytich = kho bài Kỳ Tích An đăng tay, mã bài bắt buộc KT- để không đè bài EPIX.
    const kenh = a.kenh || 'epix'
    if (!['epix', 'kytich'].includes(kenh)) die('--kenh chỉ nhận epix hoặc kytich')
    const file = a.file || (kenh === 'kytich'
      ? join(homedir(), 'My Drive', 'Bai Threads - Ky Tich', 'An dang tay', 'Kho bai An', 'kho-bai.json')
      : env.THREADS_KHO_FILE || join(homedir(), 'My Drive', 'Bai Threads - EPIX', 'Kho bai Chau', 'kho-bai.json'))
    if (!existsSync(file)) die('Không thấy file ' + file)
    let list
    try { list = JSON.parse(readFileSync(file, 'utf8')) } catch (x) { die('File lỗi JSON: ' + x.message) }
    if (!Array.isArray(list)) die('File phải là một mảng bài')
    const base = dirname(file)
    const MA = /^[A-Za-z0-9_-]{3,60}$/
    const rows = [], imgs = [], bad = []
    for (const [i, x] of list.entries()) {
      const where = `bài ${i + 1}${x?.ma ? ' (' + x.ma + ')' : ''}`
      if (!x || !MA.test(x.ma || '')) { bad.push(where + ': mã sai'); continue }
      if ((kenh === 'kytich') !== /^KT-/.test(x.ma)) { bad.push(where + (kenh === 'kytich' ? ': bài Kỳ Tích phải có mã bắt đầu KT-' : ': mã KT- là bài Kỳ Tích, nạp bằng --kenh kytich')); continue }
      if (!String(x.chu || '').trim()) { bad.push(where + ': thiếu chữ bài'); continue }
      if (x.ngay_goi_y && !/^\d{4}-\d{2}-\d{2}$/.test(x.ngay_goi_y)) { bad.push(where + ': ngay_goi_y sai dạng'); continue }
      let anh = null
      if (x.anh) {
        const rel = String(x.anh)
        const ext = (rel.match(/\.(png|jpe?g|webp)$/i) || [])[1]?.toLowerCase()
        const abs = join(base, rel)
        if (!ext || rel.includes('..') || rel.startsWith('/')) { bad.push(where + ': đường dẫn ảnh sai'); continue }
        if (!existsSync(abs)) { bad.push(where + ': không thấy ảnh ' + rel); continue }
        anh = `${x.ma}.${ext}`
        imgs.push({ abs, anh, ext, size: statSync(abs).size })
      }
      if (x.anh_bl) {
        // Ảnh của bình luận đầu: lưu tên cố định <mã>-bl.jpg, giao diện tự tìm (không cần cột mới)
        const rel = String(x.anh_bl)
        const abs = join(base, rel)
        if (!/\.jpe?g$/i.test(rel) || rel.includes('..') || rel.startsWith('/') || !existsSync(abs)) { bad.push(where + ': ảnh bình luận sai'); continue }
        imgs.push({ abs, anh: `${x.ma}-bl.jpg`, ext: 'jpg', size: statSync(abs).size })
      }
      rows.push({ kenh, ma: x.ma, ngay_goi_y: x.ngay_goi_y || null, stt: Number.isInteger(x.stt) ? x.stt : null, loai: x.loai || null,
        chu: String(x.chu).trim(), binh_luan_dau: x.binh_luan_dau ? String(x.binh_luan_dau).trim() : null, anh, cap_nhat: new Date().toISOString() })
    }
    if (bad.length) { console.log('Bỏ qua ' + bad.length + ' bài lỗi:\n  ' + bad.join('\n  ')) }
    if (a.dry) return console.log(`Thử: ${rows.length} bài hợp lệ, ${imgs.length} ảnh. Chưa ghi gì.`)
    // Ảnh: chỉ tải ảnh mới hoặc đổi dung lượng
    const have = {}
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb.storage.from('threads-kho').list('', { limit: 1000, offset: off })
      if (error) die('Không đọc được kho ảnh: ' + error.message)
      for (const o of data) have[o.name] = o.metadata?.size
      if (data.length < 1000) break
    }
    let up = 0
    for (const im of imgs) {
      if (have[im.anh] === im.size) continue
      const type = im.ext === 'png' ? 'image/png' : im.ext === 'webp' ? 'image/webp' : 'image/jpeg'
      const { error } = await sb.storage.from('threads-kho').upload(im.anh, readFileSync(im.abs), { contentType: type, upsert: true })
      if (error) die(`Tải ảnh ${im.anh} lỗi: ${error.message}`)
      up++
    }
    for (let i = 0; i < rows.length; i += 200) await q(sb.from('threads_kho_bai').upsert(rows.slice(i, i + 200), { onConflict: 'ma' }))
    const posted = await q(sb.from('threads_kho_dang').select('ma'))
    const done = new Set(posted.map((x) => x.ma))
    const all = await q(sb.from('threads_kho_bai').select('ma').eq('kenh', kenh))
    const left = all.filter((x) => !done.has(x.ma)).length
    console.log(`OK kho ${kenh === 'kytich' ? 'Kỳ Tích' : 'EPIX'}: ${rows.length} bài (thêm mới hoặc cập nhật), tải ${up} ảnh mới. Hàng chờ còn ${left} bài${left < 30 ? ' (dưới 30, nên nạp thêm)' : ''}.`)
    return
  }

  if (cmd === 'threads-kt-anh') {
    // SQL 028 (07/12): tải 1 lần ảnh Kỳ Tích cho Muse nạp bài (ảnh mt-, uu_tien chinh, thiết bị máy tính trong kho-anh.csv)
    // lên bucket threads-kho tên kt-<file>, rồi ghi danh sách cho phép threads_kt_anh. Chạy lại chỉ tải ảnh mới/đổi dung lượng.
    const dir = a.dir || join(homedir(), 'My Drive', 'Bai Threads - Ky Tich', 'Kho anh')
    const csvFile = join(dir, 'kho-anh.csv')
    if (!existsSync(csvFile)) die('Không thấy ' + csvFile)
    const rowsCsv = []
    {
      const t = readFileSync(csvFile, 'utf8').replace(/^﻿/, '')
      let row = [], f = '', q = false
      for (let i = 0; i < t.length; i++) {
        const c = t[i]
        if (q) { if (c === '"' && t[i + 1] === '"') { f += '"'; i++ } else if (c === '"') q = false; else f += c }
        else if (c === '"') q = true
        else if (c === ',') { row.push(f); f = '' }
        else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x !== '')) rowsCsv.push(row); row = [] }
        else f += c
      }
      if (f !== '' || row.length) { row.push(f); rowsCsv.push(row) }
    }
    const head = rowsCsv.shift().map((x) => x.trim())
    const col = (r, k) => (r[head.indexOf(k)] || '').trim()
    const TEN = /^mt-[A-Za-z0-9_-]{1,54}\.(jpg|jpeg)$/
    const list = [], bad = []
    for (const r of rowsCsv) {
      const file = col(r, 'file')
      if (!file.startsWith('mt-') || col(r, 'uu_tien') !== 'chinh' || !col(r, 'thiet_bi').toLowerCase().startsWith('máy')) continue
      if (!TEN.test(file)) { bad.push(file + ': tên không hợp lệ'); continue }
      const abs = join(dir, file)
      if (!existsSync(abs)) { bad.push(file + ': không có file'); continue }
      list.push({ goc: file, ten: 'kt-' + file, abs, size: statSync(abs).size })
    }
    if (bad.length) console.log('Bỏ qua ' + bad.length + ' ảnh:\n  ' + bad.join('\n  '))
    if (a.dry) return console.log(`Thử: ${list.length} ảnh hợp lệ. Chưa tải gì.`)
    const have = {}
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb.storage.from('threads-kho').list('', { limit: 1000, offset: off, search: 'kt-' })
      if (error) die('Không đọc được kho ảnh: ' + error.message)
      for (const o of data) have[o.name] = o.metadata?.size
      if (data.length < 1000) break
    }
    let up = 0
    for (const im of list) {
      if (have[im.ten] === im.size) continue
      const { error } = await sb.storage.from('threads-kho').upload(im.ten, readFileSync(im.abs), { contentType: 'image/jpeg', upsert: true })
      if (error) die(`Tải ảnh ${im.ten} lỗi: ${error.message}`)
      up++
    }
    await q(sb.from('threads_kt_anh').upsert(list.map(({ goc, ten }) => ({ goc, ten })), { onConflict: 'goc' }))
    const all = await q(sb.from('threads_kt_anh').select('goc'))
    console.log(`OK: ${list.length} ảnh hợp lệ, tải mới ${up}. Danh sách cho phép có ${all.length} ảnh.`)
    return
  }

  if (cmd === 'epix-kpi') {
    // Số web EPIX theo ngày: lịch tự động đọc Lovable analytics (visitors) + profiles DB EPIX rồi gọi lệnh này
    let rows
    try { rows = JSON.parse(a.file ? readFileSync(a.file, 'utf8') : String(a.json || '')) } catch { die('Cần --json hoặc --file là mảng JSON [{d, truy_cap, user_moi}]') }
    if (!Array.isArray(rows) || !rows.length) die('Mảng rỗng')
    const n = (v) => (Number.isInteger(Number(v)) && Number(v) >= 0 && v !== '' && v != null ? Number(v) : die('Số không hợp lệ: ' + v))
    const list = rows.map((r) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.d))) die('Ngày không hợp lệ: ' + r.d)
      return { d: r.d, truy_cap: n(r.truy_cap), user_moi: n(r.user_moi), cap_nhat: new Date().toISOString() }
    })
    if (new Set(list.map((r) => r.d)).size !== list.length) die('Có ngày bị trùng trong mảng')
    await q(sb.from('epix_kpi_ngay').upsert(list, { onConflict: 'd' }))
    const all = await q(sb.from('epix_kpi_ngay').select('d,truy_cap,user_moi').order('d'))
    console.log(`OK: ghi ${list.length} ngày. Bảng có ${all.length} ngày, mới nhất ${all.at(-1)?.d}.`)
    return
  }

  if (cmd === 'muse-loi') {
    // Hàng chờ báo lỗi web do Muse ghi (SQL 019). Con tổng/lịch đọc rồi giao phiên 01, xong thì đánh dấu.
    const ids = (v) => String(v).split(',').map((x) => (/^\d+$/.test(x.trim()) ? Number(x) : die('ID không hợp lệ: ' + x)))
    const set = a.giao ? ['da_giao', a.giao] : a.xong ? ['xong', a.xong] : a.bo ? ['bo', a.bo] : null
    if (set) {
      const patch = { trang_thai: set[0], xu_ly_luc: new Date().toISOString(), ...(a.note ? { ghi_chu: String(a.note).slice(0, 500) } : {}) }
      const done = await q(sb.from('muse_bao_loi').update(patch).in('id', ids(set[1])).select('id'))
      return console.log(`OK: ${done.length} báo lỗi chuyển sang "${set[0]}".`)
    }
    let qq = sb.from('muse_bao_loi').select('id,at,mo_ta,de,ky_nang,part,cau,nguon,trang_thai,ghi_chu').order('at')
    if (!a.all) qq = qq.eq('trang_thai', 'moi')
    console.log(JSON.stringify(await q(qq.limit(200)), null, 1))
    return
  }

  if (cmd === 'threads-kho-bo') {
    // Cho bài rời bảng đăng (giống nút "Bỏ qua"), không xoá bài; lấy lại được trên web. --prefix C- hoặc M-
    const prefix = String(a.prefix || '')
    if (!/^[A-Za-z0-9_-]{2,}$/.test(prefix)) die('Cần --prefix, ví dụ C-')
    const all = await q(sb.from('threads_kho_bai').select('ma').like('ma', prefix + '%'))
    const done = new Set((await q(sb.from('threads_kho_dang').select('ma'))).map((x) => x.ma))
    const rows = all.filter((x) => !done.has(x.ma)).map((x) => ({ ma: x.ma, member_id: me.id }))
    if (a.dry || !rows.length) return console.log(`${a.dry ? 'Thử: ' : ''}${rows.length} bài sẽ rời bảng. Đã đăng/bỏ từ trước: ${all.length - rows.length}.`)
    await q(sb.from('threads_kho_dang').insert(rows))
    console.log(`OK: ${rows.length} bài đã rời bảng.`)
    return
  }

  if (cmd === 'threads-day') {
    // Chỉ đọc thư mục báo cáo của tool Threads, không sửa gì trong đó. Bỏ mọi trường có tên giống khoá/token cho chắc.
    const dir = a.dir || env.THREADS_REPORT_DIR || join(homedir(), 'My Drive', 'Bai Threads - Ky Tich', '_dang-bai', 'bao-cao')
    const days = a.date ? [].concat(a.date) : [vnToday(), addDays(vnToday(), -1)]
    const SECRET = /token|secret|password|passwd|cookie|api_?key|session/i
    const clean = (v) => Array.isArray(v) ? v.map(clean)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !SECRET.test(k)).map(([k, x]) => [k, clean(x)])) : v
    for (const d of days) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) die('Ngày phải dạng YYYY-MM-DD: ' + d)
      const f = join(dir, d + '.json')
      if (!existsSync(f)) { console.log(`${d}: không có file, bỏ qua`); continue }
      let data
      try { data = clean(JSON.parse(readFileSync(f, 'utf8'))) } catch (x) { console.log(`${d}: file đang ghi dở hoặc lỗi JSON, bỏ qua (${x.message})`); continue }
      const capNhat = data.cap_nhat || null
      const cur = await q(sb.from('threads_reports').select('cap_nhat,data').eq('ngay', d).maybeSingle())
      const curSeed = cur?.data?.seeding || []
      const curOwn = (cur?.data?.bai || []).filter((x) => x.nv && x.link)
      if (cur && capNhat && Date.parse(cur.cap_nhat) === Date.parse(capNhat) && curSeed.every((x) => x.giao) && curOwn.every((x) => x.giao)) { console.log(`${d}: không đổi, bỏ qua`); continue }
      // Chia comment seeding cho nhân viên (Thiện yêu cầu 17/11): câu đã giao giữ nguyên người (theo link bài),
      // câu mới giao cho người đang ít câu nhất trong ngày, nên mỗi ngày chia gần đều (20 câu = 7/7/6).
      const staff = members.filter((m) => m.role === 'staff' && m.active && !/^Thành viên \d/.test(m.name)).sort((x, y) => (x.sort_order ?? 0) - (y.sort_order ?? 0) || x.id.localeCompare(y.id))
      // Bài của các nick mình có trường nv (Thiện 17/11: "mấy cái bài đăng của mình cũng đẩy hết vào"): chia chung một lượt
      // với comment seeding để tổng việc Threads mỗi người gần bằng nhau. Giữ người theo link như seeding.
      if (staff.length) {
        const own = (data.bai || []).filter((x) => x.nv && x.link)
        const list = [...(Array.isArray(data.seeding) ? data.seeding : []), ...own]
        const was = Object.fromEntries([...curSeed, ...curOwn].filter((x) => x.link && x.giao).map((x) => [x.link, x.giao]))
        const load = Object.fromEntries(staff.map((m) => [m.id, 0]))
        for (const x of list) if (was[x.link] in load) { x.giao = was[x.link]; load[x.giao]++ }
        for (const x of list) if (!x.giao) { x.giao = staff.reduce((b, m) => (load[m.id] < load[b.id] ? m : b)).id; load[x.giao]++ }
      }
      await q(sb.from('threads_reports').upsert({ ngay: d, cap_nhat: capNhat, data, updated_at: new Date().toISOString() }))
      console.log(`${d}: OK, ${data.bai?.length ?? 0} bài, ${data.binh_luan?.length ?? 0} bình luận, ${data.seeding?.length ?? 0} seeding`)
    }
    // Chính sách quyền riêng tư (hồ sơ Meta, Thiện duyệt 17/11): bình luận của người xem chỉ giữ tối đa 7 ngày.
    // Dòng có ngày cũ hơn 7 ngày: làm rỗng data.binh_luan, giữ số đếm trong data.tong.
    const cutoff = addDays(vnToday(), -7)
    const old = await q(sb.from('threads_reports').select('ngay,data').lt('ngay', cutoff))
    for (const r of old) {
      if (!r.data?.binh_luan?.length) continue
      await q(sb.from('threads_reports').update({ data: { ...r.data, binh_luan: [] }, updated_at: new Date().toISOString() }).eq('ngay', r.ngay))
      console.log(`${r.ngay}: đã xoá ${r.data.binh_luan.length} bình luận cũ hơn 7 ngày`)
    }
    return
  }

  if (cmd === 'check') {
    console.log(`OK: đăng nhập ${me.name} (${me.role}). Thấy ${members.length} thành viên.`)
  } else if (cmd === 'yesterday') {
    const day = a._[1] || addDays(vnToday(), -1)
    const from7 = addDays(day, -6)
    const range = (t, f) => q(sb.from(t).select('*').gte('date', f).lte('date', day))
    const [routines, checks, extras, posts, notes, ideas] = await Promise.all([
      q(sb.from('routines').select('*').eq('active', true)),
      range('daily_checks', day), range('extra_tasks', day), range('seeding_posts', from7), range('day_notes', day),
      q(sb.from('seed_ideas').select('date,topic').gte('date', addDays(day, -2)).lte('date', addDays(day, 1))),
    ])
    const staff = members.filter((m) => m.active && m.role === 'staff')
    const people = staff.map((m) => {
      const rs = routines.filter((r) => r.member_id === m.id)
      const done = rs.filter((r) => checks.some((c) => c.routine_id === r.id && c.member_id === m.id && c.date === day && c.done))
      const ex = extras.filter((e) => e.member_id === m.id && e.date === day)
      const p = posts.filter((x) => x.member_id === m.id)
      const today = p.filter((x) => x.date === day)
      return {
        name: m.name,
        routines: { done: done.length + ex.filter((e) => e.done).length, total: rs.length + ex.length, missing: rs.filter((r) => !done.includes(r)).map((r) => r.title) },
        posts: { count: today.filter((x) => x.kind === 'post').length, quota: m.seeding_quota },
        comments: { count: today.filter((x) => x.kind === 'comment').length, quota: m.comment_quota ?? 0 },
        links: today.map((x) => ({ url: x.url, group: x.group_name, kind: x.kind, question: x.question || null })),
        seeding_avg_7d: Math.round((p.length / 7) * 10) / 10,
        day_note: notes.find((n) => n.member_id === m.id && n.date === day)?.note || null,
      }
    })
    console.log(JSON.stringify({ date: day, people, recent_topics: [...new Set(ideas.map((i) => i.topic))] }, null, 2))
  } else if (cmd === 'report') {
    const date = a.date || vnToday()
    const items = a.file ? JSON.parse(readFileSync(a.file, 'utf8')) : [{ member: a.member || null, text: a.text }]
    const rows = items.map((it) => {
      if (!it.text || typeof it.text !== 'string') die('Thiếu nội dung "text"')
      return { date: it.date || date, member_id: byName(it.member), text: it.text }
    })
    // Một ngày một báo cáo cho mỗi người (member null = báo cáo chung): ghi đè nếu chạy lại
    for (const r of rows) {
      let s = sb.from('team_reports').delete().eq('date', r.date)
      s = r.member_id ? s.eq('member_id', r.member_id) : s.is('member_id', null)
      await q(s)
    }
    await q(sb.from('team_reports').insert(rows))
    console.log(`OK: đã ghi ${rows.length} báo cáo cho ngày ${date}.`)
  } else if (cmd === 'ideas') {
    if (!a.file) die('Cần --file ideas.json')
    const date = a.date || vnToday()
    const items = JSON.parse(readFileSync(a.file, 'utf8'))
    const rows = items.map((it) => {
      if (!it.topic) die('Mỗi thẻ cần "topic"')
      // Thẻ dạng mới: câu học viên hỏi nguyên văn + nguồn/giờ/số lần (lưu ở cột angle dạng "meta:{json}", không cần đổi bảng)
      if (it.source !== undefined) {
        if (!['web', 'zalo'].includes(it.source)) die('"source" phải là web hoặc zalo')
        if (!it.question) die('Thẻ câu hỏi cần "question" (nguyên văn, đã che thông tin cá nhân)')
        const meta = { src: it.source, at: it.asked_at || null, n: Number(it.times) || 1, ans: it.answer || null }
        return { date: it.date || date, topic: it.topic, question: it.question, angle: 'meta:' + JSON.stringify(meta), gift_doc: null, assigned_to: byName(it.assigned_to) }
      }
      return { date: it.date || date, topic: it.topic, question: it.question || null, angle: it.angle || null, gift_doc: it.gift_doc || null, assigned_to: byName(it.assigned_to) }
    })
    // --replace: bỏ các thẻ của ngày đó CHƯA AI NHẬN rồi ghi bộ mới (thẻ đã có người nhận giữ nguyên)
    let removed = 0
    if (a.replace) removed = (await q(sb.from('seed_ideas').delete().eq('date', date).is('taken_by', null).select('id'))).length
    await q(sb.from('seed_ideas').insert(rows))
    console.log(`OK: đã thêm ${rows.length} thẻ gợi ý cho ngày ${date}${a.replace ? ` (thay ${removed} thẻ cũ chưa ai nhận)` : ''}.`)
  } else if (cmd === 'to-review') {
    // Không ghi ngày: lấy hôm qua + bài/comment CHƯA CHẤM của 3 ngày trước đó (bù khi lượt sáng bỏ bước chấm,
    // như 07/11 và 10/11 mất trắng 24 + 62 bài). Ghi ngày cụ thể thì chỉ ngày đó như cũ.
    const day = a._[1] || addDays(vnToday(), -1)
    const from = a._[1] ? day : addDays(day, -(Number(a.days ?? 3)))
    let pq = sb.from('seeding_posts').select('*').gte('date', from).lte('date', day)
    if (a.kind) {
      if (!['post', 'comment'].includes(a.kind)) die('--kind phải là post hoặc comment')
      pq = pq.eq('kind', a.kind)
    }
    const posts = await q(pq.order('created_at'))
    const ids = posts.map((p) => p.id)
    const done = ids.length ? await q(sb.from('seeding_reviews').select('post_id').in('post_id', ids)) : []
    const doneSet = new Set(done.map((r) => r.post_id))
    const ideaIds = [...new Set(posts.map((p) => p.idea_id).filter(Boolean))]
    const ideas = ideaIds.length ? await q(sb.from('seed_ideas').select('id,topic').in('id', ideaIds)) : []
    const nameOf = Object.fromEntries(members.map((m) => [m.id, m.name]))
    // Bài trả lời: kèm câu nhân viên đã comment để bot tìm đúng comment trên bài gốc
    const tIds = [...new Set(posts.map((p) => p.target_id).filter(Boolean))]
    const said = tIds.length ? Object.fromEntries((await q(sb.from('seed_targets').select('id,comment_text').in('id', tIds))).map((t) => [t.id, t.comment_text])) : {}
    const out = posts.filter((p) => a.all || !doneSet.has(p.id)).map((p) => ({
      post_id: p.id, member: nameOf[p.member_id], date: p.date, posted_at: p.created_at, url: p.url,
      group: p.group_name, kind: p.kind, question: p.question || null, idea_topic: ideas.find((i) => i.id === p.idea_id)?.topic || null,
      already_reviewed: doneSet.has(p.id), comment_text: p.target_id ? said[p.target_id] || null : null,
    }))
    console.log(JSON.stringify({ date: day, from, total_posts: posts.length, to_review: out.length, posts: out }, null, 2))
  } else if (cmd === 'reviews') {
    if (!a.file) die('Cần --file reviews.json')
    const input = JSON.parse(readFileSync(a.file, 'utf8'))
    const date = input.date || addDays(vnToday(), -1)
    const STATUS = ['live', 'hidden', 'removed', 'pending', 'unreachable']
    const FLAGS = ['dong_vai_hoc_vien', 'chep_tin_khach', 'spam_link', 'sai_group', 'van_mau']
    const int = (v, k) => {
      if (v === null || v === undefined || v === '') return null
      const n = Number(v)
      if (!Number.isInteger(n) || n < 0) die(`"${k}" phải là số nguyên ≥ 0 hoặc null`)
      return n
    }
    const reviews = (input.reviews || []).map((r) => {
      if (!r.post_id) die('Mỗi review cần "post_id" (lấy từ lệnh to-review)')
      if (!STATUS.includes(r.status)) die(`status phải là: ${STATUS.join(', ')}`)
      const flags = r.rule_flags || []
      const bad = flags.filter((f) => !FLAGS.includes(f))
      if (bad.length) die(`rule_flags không hợp lệ: ${bad.join(', ')} (chỉ: ${FLAGS.join(', ')})`)
      const score = r.score == null ? null : Number(r.score)
      if (score != null && !(Number.isInteger(score) && score >= 1 && score <= 5)) die('score phải 1–5')
      return {
        post_id: r.post_id, checked_at: new Date().toISOString(), status: r.status,
        reactions: int(r.reactions, 'reactions'), comments: int(r.comments, 'comments'), shares: int(r.shares, 'shares'),
        asker_replied: typeof r.asker_replied === 'boolean' ? r.asker_replied : null,
        score, good: r.good || null, improve: r.improve || null, suggestion: r.suggestion || null, rule_flags: flags,
      }
    })
    const feedback = (input.feedback || []).map((f) => {
      if (!f.text) die('Mỗi feedback cần "text"')
      return { date: f.date || date, member_id: byName(f.member), text: f.text }
    })
    if (reviews.length) await q(sb.from('seeding_reviews').upsert(reviews, { onConflict: 'post_id' }))
    if (feedback.length) await q(sb.from('member_feedback').upsert(feedback, { onConflict: 'date,member_id' }))
    console.log(`OK: đã ghi ${reviews.length} review, ${feedback.length} nhận xét tổng (ngày ${date}).`)
  } else if (cmd === 'groups') {
    const groups = await q(sb.from('seed_groups').select('name,url').eq('active', true).order('sort_order'))
    console.log(JSON.stringify(groups, null, 2))
  } else if (cmd === 'targets') {
    if (!a.file) die('Cần --file targets.json')
    const items = JSON.parse(readFileSync(a.file, 'utf8'))
    const groups = await q(sb.from('seed_groups').select('id,name'))
    // Chia bài theo tỉ lệ cài ở tab Cài đặt (ô "cmt/ngày" = comment_quota): An 10 · Châu 10 → 50/50 (Thiện chốt 08/11).
    // Cân theo số bài ĐANG MỞ của từng người (chưa ai bấm Đã seeding/Bỏ qua), không chỉ bài hôm nay,
    // nên ai đang ôm ít thì được giao trước. Áp cho mọi group (Key Aptis miễn phí, Hội review đề...).
    const { staff, load } = await openLoad()
    const nextStaff = () => {
      if (!staff.length) return null
      const m = staff.reduce((b, x) => (load[x.id] / x.comment_quota < load[b.id] / b.comment_quota ? x : b))
      load[m.id]++
      return m.id
    }
    // Cùng 1 bài có 2 dạng link (vd groups/hoireviewdeaptis/... = groups/1551779633112657/...): đổi về dạng số
    // và chống trùng theo MÃ BÀI, giống hàm Muse (SQL 010), để bot và Muse không ghi 1 bài 2 lần.
    const alias = { hoireviewdeaptis: '1551779633112657' }
    const al = await sb.from('fb_group_alias').select('alias,group_num') // có sau SQL 010; chưa có thì dùng bảng trên
    if (!al.error) for (const r of al.data || []) alias[r.alias.toLowerCase()] = r.group_num
    const norm = (u) => {
      const m = String(u).match(/^https?:\/\/(?:www\.|m\.|web\.)?facebook\.com\/groups\/([A-Za-z0-9._-]+)\/(?:posts|permalink)\/(\d+)/)
      return m ? `https://www.facebook.com/groups/${alias[m[1].toLowerCase()] || m[1]}/posts/${m[2]}/` : u
    }
    const postId = (u) => (String(u).match(/\/groups\/[^/?#]+\/(?:posts|permalink)\/(\d+)/) || [])[1]
    const have = new Set()
    for (let from = 0; ; from += 1000) {
      const d = await q(sb.from('seed_targets').select('url').range(from, from + 999))
      d.forEach((x) => { const id = postId(x.url); if (id) have.add(id) })
      if (d.length < 1000) break
    }
    let dup = 0, ngoai = 0
    const rows = items.flatMap((t) => {
      if (!SEED_GROUPS.some((g) => g.toLowerCase() === String(t.group || '').toLowerCase())) { ngoai++; return [] }
      if (!/^https?:\/\//i.test(t.url || '')) die('Mỗi cơ hội cần "url" bắt đầu bằng https://')
      if (!t.question) die('Mỗi cơ hội cần "question" (nội dung bài nguyên văn, đã che thông tin cá nhân)')
      const url = norm(t.url), id = postId(url)
      if (id && have.has(id)) { dup++; return [] }
      if (id) have.add(id)
      const g = groups.find((x) => x.name.toLowerCase() === String(t.group || '').toLowerCase())
      return [{ date: t.date || vnToday(), url, group_id: g?.id ?? null, group_name: g?.name ?? t.group ?? null, question: t.question, angle: t.angle || null, assigned_to: t.assigned_to ? byName(t.assigned_to) : nextStaff() }]
    })
    // Bài đã có (trùng url) thì giữ nguyên, không reset trạng thái người đã nhận
    const added = rows.length ? await q(sb.from('seed_targets').upsert(rows, { onConflict: 'url', ignoreDuplicates: true }).select('id')) : []
    dup += rows.length - added.length
    console.log(`OK: thêm ${added.length} cơ hội mới (${dup} bài đã có, bỏ qua${ngoai ? `; ${ngoai} bài ngoài group seeding, bỏ` : ''}).`)
  } else if (cmd === 'kho-fill') {
    // Kho ý tưởng chung (Thiện chốt 06/11): nạp HẾT câu trong kho hỏi đáp chưa có trên dashboard; web luôn hiện 30 câu
    // chưa ai lấy và chưa bị bỏ qua. Còn ít hơn --min (mặc định 60) câu trống thì nạp lại câu cũ dùng lâu nhất.
    const MIN = Number(a.min) || 60
    const today = vnToday()
    if (!existsSync(KHO_FILE)) die('Chưa có kho, chạy kho-build trước')
    const kho = JSON.parse(readFileSync(KHO_FILE, 'utf8'))
    // Supabase chỉ trả tối đa 1.000 dòng mỗi lượt: phải đọc hết từng trang. Trước 26/12 đọc thiếu nên mỗi lần chạy lại nạp trùng gần cả kho
    // (133 nghìn dòng mà chỉ 3.530 câu khác nhau).
    const { count: tong, error: loiDem } = await sb.from('seed_ideas').select('id', { count: 'exact', head: true })
    if (loiDem || tong == null) die('Không đếm được kho ý tưởng, dừng để khỏi nạp trùng')
    if (tong > 20000) return console.log(`OK: kho ý tưởng đang có ${tong} dòng (còn dòng trùng chưa dọn), không nạp thêm.`)
    const all = []
    for (let from = 0; ; from += 1000) {
      const d = await q(sb.from('seed_ideas').select('question,date,taken_by,skipped_at').order('id').range(from, from + 999))
      all.push(...d)
      if (d.length < 1000) break
    }
    if (all.length < tong) die(`Chỉ đọc được ${all.length}/${tong} dòng kho ý tưởng, dừng để khỏi nạp trùng`)
    const usedOn = new Map()
    all.forEach((p) => { const k = normQ(p.question || ''); if (!usedOn.has(k) || usedOn.get(k) < p.date) usedOn.set(k, p.date) })
    const freeNow = all.filter((p) => !p.taken_by && !p.skipped_at).length
    const fresh = pickFromKho(kho, kho.length, usedOn).filter((k) => !usedOn.has(normQ(k.q)))
    let picks = fresh
    if (freeNow + fresh.length < MIN) picks = picks.concat(pickFromKho(kho, MIN - freeNow - fresh.length, usedOn).filter((k) => usedOn.has(normQ(k.q))))
    if (!picks.length) return console.log(`OK: kho đã nạp hết, đang có ${freeNow} câu trống.`)
    const ddmmhh = (at) => `${at.slice(8, 10)}/${at.slice(5, 7)} ${at.slice(11, 16)}`
    const rows = picks.map((k) => ({ date: today, topic: k.topic, question: k.q, angle: 'meta:' + JSON.stringify({ src: 'zalo', at: ddmmhh(k.at), n: k.times, ans: k.a }), gift_doc: null, assigned_to: null }))
    for (let i = 0; i < rows.length; i += 200) await q(sb.from('seed_ideas').insert(rows.slice(i, i + 200)))
    console.log(`OK: nạp ${rows.length} câu (${fresh.length} câu mới), kho trên dashboard giờ có ${freeNow + rows.length} câu trống.`)
  } else if (cmd === 'chia-lai') {
    // Chia lại bài cần trả lời CHƯA AI NHẬN (status new) cho đều theo tỉ lệ ở tab Cài đặt. Bài đã nhận/đã seeding/bỏ qua giữ nguyên.
    // Mặc định chỉ in kế hoạch; thêm --apply mới ghi (đổi dữ liệu: cần Thiện duyệt).
    // --deu: chia đều mọi người, bỏ qua tỉ lệ ở Cài đặt (dùng khi Thiện bảo chia đều ngay mà ô cmt/ngày chưa sửa)
    const { staff: st0, open } = await openLoad()
    const staff = a.deu ? st0.map((m) => ({ ...m, comment_quota: 1 })) : st0
    if (!staff.length) die('Không có nhân viên nào có tỉ lệ > 0')
    const name = (id) => members.find((m) => m.id === id)?.name || (id ? 'người khác' : 'chưa giao')
    const count = (rows, key) => { const c = {}; for (const t of rows) c[name(t[key])] = (c[name(t[key])] || 0) + 1; return Object.entries(c).map(([k, v]) => k + ' ' + v).join(', ') || '0' }
    const plan = [], after = Object.fromEntries(staff.map((m) => [m.id, 0]))
    console.log('Tỉ lệ (ô cmt/ngày ở Cài đặt): ' + staff.map((m) => `${m.name} ${m.comment_quota}`).join(' · '))
    // Chia riêng từng group để cả Key Aptis miễn phí lẫn Hội review đề đều đúng tỉ lệ
    for (const g of SEED_GROUPS) {
      const rows = open.filter((t) => t.group_name === g)
      const load = Object.fromEntries(staff.map((m) => [m.id, 0]))
      for (const t of rows) if (t.status === 'taken' && t.taken_by in load) load[t.taken_by]++
      const free = rows.filter((t) => t.status === 'new').sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.id < y.id ? -1 : 1))
      const before = count(free, 'assigned_to')
      for (const t of free) {
        const m = staff.reduce((b, x) => (load[x.id] / x.comment_quota < load[b.id] / b.comment_quota ? x : b))
        load[m.id]++
        if (t.assigned_to !== m.id) plan.push({ id: t.id, to: m.id })
      }
      for (const m of staff) after[m.id] += load[m.id]
      console.log(`${g}: ${rows.length} bài mở, ${rows.length - free.length} đã có người nhận. Chưa nhận trước: ${before} → sau: ${staff.map((m) => m.name + ' ' + load[m.id]).join(', ')}`)
    }
    console.log('Tổng sau khi chia: ' + staff.map((m) => `${m.name} ${after[m.id]}`).join(' · '))
    console.log(`Cần đổi người: ${plan.length} bài`)
    if (!a.apply) { console.log('Chưa ghi. Thêm --apply để ghi.'); process.exit(0) }
    for (const m of staff) {
      const ids = plan.filter((p) => p.to === m.id).map((p) => p.id)
      for (let i = 0; i < ids.length; i += 200) await q(sb.from('seed_targets').update({ assigned_to: m.id }).in('id', ids.slice(i, i + 200)).eq('status', 'new').select('id'))
    }
    console.log(`OK: đã chia lại ${plan.length} bài.`)
  } else if (cmd === 'tien-do') {
    // Số liệu giống trang Cả đội: bài seeding hôm nay / seeding_quota; bài cần trả lời = bài ở 2 group seeding,
    // từ 05/11, còn mở và đang giao cho người đó (bài trả lời không có chỉ tiêu, phải trả lời hết)
    const today = vnToday()
    const GROUPS = SEED_GROUPS, FROM = SEED_FROM
    const staff = members.filter((m) => m.role === 'staff' && m.active && !/^Thành viên \d/.test(m.name))
    const posts = await q(sb.from('seeding_posts').select('member_id,kind').eq('date', today))
    const open = (await q(sb.from('seed_targets').select('group_name,date,status,assigned_to,taken_by').in('status', ['new', 'taken'])))
      .filter((t) => GROUPS.includes(t.group_name) && t.date >= FROM)
    // Comment seeding Threads được giao trong ngày (threads_reports.data.seeding[].giao) và số câu đã tích (threads_seed_done)
    const thRow = await q(sb.from('threads_reports').select('data').eq('ngay', today).maybeSingle())
    const thSeed = [...(thRow?.data?.seeding || []), ...(thRow?.data?.bai || []).filter((x) => x.nv && x.link)]
    const thDone = await sb.from('threads_seed_done').select('link,member_id').eq('ngay', today).then((r) => r.data || [])
    const thDoneLinks = new Set(thDone.map((x) => x.link))
    const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' }).format(new Date())
    const [, mm, dd] = today.split('-')
    const lines = [`📊 Seeding ${Number(hour)}h · ${dd}/${mm}`], warn = [], du = [], thieu = []
    let conDang = 0, conTL = 0
    for (const m of staff) {
      const mine = posts.filter((p) => p.member_id === m.id)
      const dang = mine.filter((p) => p.kind === 'post').length, tl = mine.filter((p) => p.kind === 'comment').length
      const qd = m.seeding_quota || 0, cd = Math.max(0, qd - dang)
      const ct = open.filter((t) => (t.status === 'new' && t.assigned_to === m.id) || (t.status === 'taken' && t.taken_by === m.id)).length
      conDang += cd; conTL += ct
      const ok = cd === 0 && ct === 0
      const thMine = thSeed.filter((x) => x.giao === m.id), thOk = thMine.filter((x) => thDoneLinks.has(x.link)).length
      const thOwn = thMine.filter((x) => x.nv), thOwnOk = thOwn.filter((x) => thDoneLinks.has(x.link)).length
      const th = thMine.length ? ` · Threads ${thOk}/${thMine.length}${thOwn.length ? ` (bài mình ${thOwnOk}/${thOwn.length})` : ''}` : ''
      lines.push(`${ok ? '✅ ' : ''}${m.name}: đăng ${dang}/${qd}${cd ? ` (còn ${cd})` : ''} · đã trả lời ${tl}${ct ? `, còn ${ct} bài chưa trả lời` : ', hết bài cần trả lời'}${th}`)
      if (!dang && !tl) warn.push(`⚠️ ${m.name} chưa làm bài nào hôm nay`)
      ;(ok ? du : thieu).push(ok ? m.name : `${m.name} còn ${[cd && cd + ' bài đăng', ct && ct + ' bài trả lời'].filter(Boolean).join(', ')}`)
    }
    const chuaGiao = open.filter((t) => t.status === 'new' && !t.assigned_to).length
    lines.push(`Cả đội: còn ${conDang} bài đăng · ${conTL} bài trả lời${chuaGiao ? ` · ${chuaGiao} bài chưa giao ai` : ''}`)
    lines.push(...warn)
    if (a.chot) lines.push(`Chốt ngày: ${du.length ? 'đủ chỉ tiêu: ' + du.join(', ') : 'chưa ai đủ chỉ tiêu'}${thieu.length ? '. Thiếu: ' + thieu.join('; ') : ''}`)
    console.log(lines.slice(0, 8).join('\n'))
  } else if (cmd === 'bv-get') {
    const COLS = ['tasks', 'ideas', 'focus', 'reports', 'days', 'meta']
    const col = a._[1]
    if (col && !COLS.includes(col)) die('col phải là một trong: ' + COLS.join(', '))
    let rows = [], from = 0
    for (;;) { // lấy hết, mỗi lần 1000 dòng
      let p = sb.from('owner_docs').select('col,id,data').order('col').order('id').range(from, from + 999)
      if (col) p = p.eq('col', col)
      if (a.id) p = p.in('id', [].concat(a.id))
      const d = await q(p); rows = rows.concat(d); if (d.length < 1000) break; from += 1000
    }
    console.log(JSON.stringify(rows, null, 1))
  } else if (cmd === 'bv-put') {
    if (!a.file) die('Cần --file x.json')
    const raw = JSON.parse(readFileSync(a.file, 'utf8'))
    // Nhận cả file xuất từ trang cũ: { tasks: [{id,data}], ideas: [...], meta: [...], ... }
    const rows = Array.isArray(raw) ? raw : Object.entries(raw).filter(([k, v]) => !k.startsWith('_') && Array.isArray(v)).flatMap(([col, v]) => v.map((x) => ({ col, id: x.id, data: x.data })))
    for (const r of rows) if (!r.col || !r.id || typeof r.data !== 'object' || r.data === null) die('Mỗi dòng cần col, id, data (object)')
    let n = 0
    for (let i = 0; i < rows.length; i += 200) {
      let chunk = rows.slice(i, i + 200)
      if (a.merge) {
        const old = await q(sb.from('owner_docs').select('col,id,data').in('id', chunk.map((r) => r.id)))
        chunk = chunk.map((r) => { const o = old.find((x) => x.col === r.col && x.id === r.id); return { ...r, data: { ...(o?.data || {}), ...r.data } } })
      }
      await q(sb.from('owner_docs').upsert(chunk.map((r) => ({ col: r.col, id: String(r.id), data: r.data, updated_at: new Date().toISOString() })), { onConflict: 'col,id' }))
      n += chunk.length
    }
    const by = {}; rows.forEach((r) => { by[r.col] = (by[r.col] || 0) + 1 })
    console.log(`OK: đã ghi ${n} bản ghi Bàn việc (${Object.entries(by).map(([k, v]) => k + ' ' + v).join(', ')}).`)
  } else if (cmd === 'bv-del') {
    if (!a.col || !a.id) die('Cần --col và ít nhất một --id')
    const ids = [].concat(a.id)
    const d = await q(sb.from('owner_docs').delete().eq('col', a.col).in('id', ids).select('id'))
    console.log(`OK: đã xoá ${d.length}/${ids.length} bản ghi ${a.col}.`)
  } else if (cmd === 'affiliate') {
    // Đơn affiliate: file là kết quả SELECT bên web Kỳ Tích (chỉ đọc), mỗi phần tử
    // { id, voucher_code, plan_key, amount_vnd, paid_at } của payments status='paid'. KHÔNG kèm email/tên/user_id.
    // Hoa hồng cố định 10% số tiền thực trả (Thiện chốt 12/11). Đơn đã có (trùng id) thì ghi đè số liệu.
    if (!a.file) die('Cần --file affiliate.json')
    const items = JSON.parse(readFileSync(a.file, 'utf8'))
    if (!Array.isArray(items)) die('File phải là mảng đơn')
    const codes = await q(sb.from('affiliate_codes').select('code,member_id').eq('active', true))
    const byCode = Object.fromEntries(codes.map((c) => [c.code.toUpperCase(), c.member_id]))
    const vnMonth = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit' }).format(new Date(iso)).slice(0, 7)
    const skip = []
    const rows = items.flatMap((o) => {
      const code = String(o.voucher_code || '').trim().toUpperCase()
      if (!o.id || !o.paid_at || !(code in byCode)) { skip.push(code || '(trống)'); return [] }
      const amount = Math.max(0, Math.round(Number(o.amount_vnd) || 0))
      return [{ payment_id: o.id, code, member_id: byCode[code], paid_at: o.paid_at, month: vnMonth(o.paid_at), plan_key: o.plan_key || null,
        amount_vnd: amount, commission_vnd: Math.round(amount * 0.1), synced_at: new Date().toISOString() }]
    })
    if (rows.length) await q(sb.from('affiliate_orders').upsert(rows, { onConflict: 'payment_id' }))
    const m = vnToday().slice(0, 7)
    const all = await q(sb.from('affiliate_orders').select('member_id,amount_vnd,commission_vnd').eq('month', m))
    const nm = Object.fromEntries(members.map((x) => [x.id, x.name]))
    const sum = {}; for (const o of all) { const k = nm[o.member_id]; sum[k] = sum[k] || [0, 0, 0]; sum[k][0]++; sum[k][1] += o.amount_vnd; sum[k][2] += o.commission_vnd }
    console.log(`OK: ghi ${rows.length} đơn${skip.length ? `, bỏ ${skip.length} (mã không có trong danh sách: ${[...new Set(skip)].join(', ')})` : ''}.`)
    console.log(`Tháng ${m}: ` + (Object.entries(sum).map(([k, v]) => `${k} ${v[0]} đơn, ${v[1].toLocaleString('vi-VN')}đ, hoa hồng ${v[2].toLocaleString('vi-VN')}đ`).join(' · ') || 'chưa có đơn'))
  } else if (cmd === 'review-moi' || cmd === 'lang-nghe-moi') {
    // Đọc dữ liệu Muse đẩy lên (SQL 010): review đề / lắng nghe mới hơn mốc. Mặc định review 48 giờ, lắng nghe 24 giờ.
    // --since <ISO> để lấy sau đúng mốc (vd lần gom key trước). In JSON cho lịch trên máy đọc.
    const isReview = cmd === 'review-moi'
    const since = a.since || new Date(Date.now() - (Number(a.hours) || (isReview ? 48 : 24)) * 3600e3).toISOString()
    const table = isReview ? 'group_reviews' : 'group_listening'
    const rows = await q(sb.from(table).select('*').gt('created_at', since).order('created_at'))
    console.log(JSON.stringify({ since, count: rows.length, items: rows }, null, 2))
  } else if (cmd === 'nguon') {
    // So nguồn bot (Claude quét) và Muse trong 1 ngày, CHỈ ĐỌC. Không in tên người, nội dung bài hay mã.
    const day = a.date || vnToday()
    const from = new Date(day + 'T00:00:00+07:00').toISOString(), to = new Date(addDays(day, 1) + 'T00:00:00+07:00').toISOString()
    const pid = (u) => (String(u).match(/\/groups\/[^/?#]+\/(?:posts|permalink)\/(\d+)/) || [])[1] || null
    const count = (rows, k) => rows.reduce((o, r) => ((o[r[k]] = (o[r[k]] || 0) + 1), o), {})
    const t = await q(sb.from('seed_targets').select('url,group_name,source,created_at').eq('date', day).order('created_at'))
    const rv = await sb.from('group_reviews').select('url,group_name,source,created_at').gte('created_at', from).lt('created_at', to).order('created_at')
    const ln = await sb.from('group_listening').select('url,group_name,kind,level,source,created_at').gte('created_at', from).lt('created_at', to).order('created_at')
    const mc = await sb.from('muse_calls').select('fn,ok,added,note').gte('at', from).lt('at', to)
    const calls = {}
    for (const c of mc.data || []) {
      const x = (calls[c.fn] ||= { lan_goi: 0, loi_ma_hoac_goi: 0, da_them: 0, trung: 0, loi: 0 })
      x.lan_goi++
      if (!c.ok) { x.loi_ma_hoac_goi++; continue }
      x.da_them += c.added
      const m = String(c.note || '').match(/trùng (\d+), lỗi (\d+)/)
      if (m) { x.trung += +m[1]; x.loi += +m[2] }
    }
    const tRows = t.map((r) => ({ post_id: pid(r.url), group_name: r.group_name, source: r.source ?? 'bot', created_at: r.created_at }))
    console.log(JSON.stringify({
      date: day,
      seed_targets: { tong: tRows.length, theo_nguon: count(tRows, 'source'), dong: tRows },
      group_reviews: rv.error ? { loi: rv.error.message } : { tong: rv.data.length, theo_nguon: count(rv.data, 'source'), dong: rv.data.map((r) => ({ post_id: pid(r.url), group: r.group_name, source: r.source, created_at: r.created_at })) },
      group_listening: ln.error ? { loi: ln.error.message } : { tong: ln.data.length, theo_nguon: count(ln.data, 'source'), dong: ln.data.map((r) => ({ post_id: pid(r.url), group: r.group_name, kind: r.kind, level: r.level, source: r.source, created_at: r.created_at })) },
      muse_calls: mc.error ? { loi: mc.error.message } : calls,
    }, null, 2))
  } else if (['day-review', 'day-lang-nghe', 'threads-rieng'].includes(cmd)) {
    // Thay Muse từ 31/12/2026: gọi đúng cổng của Muse nên mọi luật kiểm và chống trùng giữ nguyên
    if (!a.file) die('Cần --file x.json (mảng các mục)')
    const items = JSON.parse(readFileSync(a.file, 'utf8'))
    if (!Array.isArray(items)) die('File phải là một mảng JSON')
    const fn = { 'day-review': 'muse_them_review', 'day-lang-nghe': 'muse_them_lang_nghe', 'threads-rieng': 'muse_nap_threads_rieng' }[cmd]
    let them = 0, trung = 0
    const loi = []
    for (let i = 0; i < items.length; i += 50) {
      const { data, error } = await sb.rpc(fn, { items: items.slice(i, i + 50) })
      if (error) {
        if (/Thiếu mã kết nối/.test(error.message)) return console.log(`CHƯA MỞ CỔNG: cần chạy SQL 035 trên dashboard. Giữ file ${a.file} để nạp sau.`)
        die(error.message)
      }
      them += data.them ?? data.da_them ?? 0
      trung += data.trung ?? data.trung_bo_qua ?? 0
      for (const l of data.loi || []) loi.push({ ...l, muc: (l.muc || 0) + i })
    }
    console.log(JSON.stringify({ gui: items.length, them, trung, loi }, null, 1))
  } else if (cmd === 'threads-rieng-co') {
    const since = new Date(Date.now() - Number(a.days || 7) * 86400e3).toISOString()
    const rows = await q(sb.from('threads_rieng').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(1000))
    console.log(JSON.stringify(rows.map((r) => ({ loai: r.loai, link: r.link, anh: r.anh, trang_thai: r.trang_thai, luc: r.created_at, chu: r.loai === 'bai' ? r.chu : String(r.chu).slice(0, 90) })), null, 1))
  } else if (cmd === 'threads-doi' || cmd === 'threads-doi-co') {
    // Hàng Threads EPIX của An, Châu, Quyên (31/12, Thiện chốt chia đều). Không thêm bảng mới:
    //   bài và câu rep nằm chung threads_kho_bai (kenh epix), rep có loai = 'rep', mã R-<mã bài Threads>, nguon = link bài của họ.
    //   stt chia 3 dư 0 = An, 1 = Châu, 2 = Quyên; stt dưới 281 (nạp trước khi thêm Quyên) vẫn chẵn An, lẻ Châu. Giống chuCua trong KhoBai.jsx.
    //   Đã đăng / bỏ: threads_kho_dang. Đã rep: threads_seed_done.
    const THU_TU = ['an', 'châu', 'quyên'], goi = (m) => m.name.trim().split(' ').pop().toLowerCase()
    const nguoi = (await q(sb.from('members').select('id,name'))).filter((m) => /(^|\s)(an|châu|quyên)$/i.test(m.name.trim())).sort((x, y) => THU_TU.indexOf(goi(x)) - THU_TU.indexOf(goi(y)))
    if (nguoi.map(goi).join() !== THU_TU.join()) die('Cần đúng An, Châu, Quyên, đang thấy ' + nguoi.map(goi).join(', '))
    const chu3 = (stt) => (stt ?? 0) % ((stt ?? 0) < 281 ? 2 : 3)
    const cho = await q(sb.from('threads_kho_bai').select('ma,stt,loai,chu,anh,nguon,tao_luc,threads_kho_dang(ma)').eq('kenh', 'epix').is('threads_kho_dang', null).order('tao_luc', { ascending: false }).limit(1000))
    const tu = new Date(Date.now() - 3 * 86400e3).toISOString()
    const daRep = new Set((await q(sb.from('threads_seed_done').select('link').gte('done_at', new Date(Date.now() - 10 * 86400e3).toISOString()))).map((x) => x.link))
    const conRep = cho.filter((x) => x.loai === 'rep' && x.tao_luc >= tu && !daRep.has(x.nguon))
    const conBai = cho.filter((x) => x.loai !== 'rep')
    const dem = (ds, k) => ds.filter((x) => chu3(x.stt) === k).length
    const tinhTrang = (b, r) => nguoi.map((m, k) => `${m.name.split(' ').pop()}: còn ${dem(b, k)} bài, ${dem(r, k)} câu rep`).join(' · ')
    if (cmd === 'threads-doi-co') {
      const gan = await q(sb.from('threads_kho_bai').select('ma,loai,chu,anh,nguon,tao_luc').eq('kenh', 'epix').gte('tao_luc', new Date(Date.now() - Number(a.days || 14) * 86400e3).toISOString()).order('tao_luc', { ascending: false }).limit(1000))
      return console.log(JSON.stringify({ tinh_trang: tinhTrang(conBai, conRep), da_co: gan.map((x) => ({ loai: x.loai === 'rep' ? 'rep' : 'bai', nguon: x.nguon, anh: x.anh, chu: String(x.chu).slice(0, 110) })) }, null, 1))
    }
    if (!a.file) die('Cần --file')
    let list
    try { list = JSON.parse(readFileSync(a.file, 'utf8')) } catch (x) { die('File lỗi JSON: ' + x.message) }
    if (!Array.isArray(list) || list.length > 100) die('File phải là mảng, tối đa 100 mục')
    const LINK = /^https:\/\/www\.threads\.com\/@[^/\s]{1,60}\/post\/([A-Za-z0-9_-]{3,60})$/
    const daCo = await q(sb.from('threads_kho_bai').select('ma,chu,nguon').eq('kenh', 'epix').order('tao_luc', { ascending: false }).limit(1000))
    const ma = new Set(daCo.map((x) => x.ma)), chuCo = new Set(daCo.map((x) => x.chu)), nguonCo = new Set(daCo.map((x) => x.nguon).filter(Boolean))
    const rieng = new Set((await q(sb.from('threads_rieng').select('ma').eq('loai', 'rep').order('created_at', { ascending: false }).limit(1000))).map((x) => x.ma))
    const anhCo = new Set()
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb.storage.from('threads-kho').list('', { limit: 1000, offset: off })
      if (error) die('Không đọc được kho ảnh: ' + error.message)
      data.forEach((o) => anhCo.add(o.name))
      if (data.length < 1000) break
    }
    const so = { bai: [0, 1, 2].map((k) => dem(conBai, k)), rep: [0, 1, 2].map((k) => dem(conRep, k)) }
    const max = await q(sb.from('threads_kho_bai').select('stt').eq('kenh', 'epix').not('stt', 'is', null).order('stt', { ascending: false }).limit(1))
    let stt = (max[0]?.stt ?? -1) + 1
    const rows = [], loi = []
    let trung = 0
    list.forEach((x, i) => {
      const chu = String(x?.chu || '').trim(), bl = String(x?.binh_luan_dau || '').trim(), link = String(x?.link || '').trim().split('?')[0]
      const ca = chu + ' ' + bl, e = [], rep = x?.loai === 'rep'
      if (!['bai', 'rep'].includes(x?.loai)) e.push('loai phải là bai hoặc rep')
      if (!chu || chu.length > 480 || bl.length > 480) e.push('chữ trống hoặc quá 480 ký tự')
      if (!LINK.test(link)) e.push('link phải là https://www.threads.com/@nick/post/MÃ')
      if (/[–—]/.test(ca)) e.push('có gạch dài')
      if (/#\S/.test(ca)) e.push('có hashtag')
      if (/kỳ\s*tích|ky\s*tich|aptis/i.test(ca)) e.push('nhắc Kỳ Tích hoặc Aptis')
      if (/đề\s+thật|\bleak|lộ\s+đề|y\s*chang|cam\s+kết|bao\s+đậu|chắc\s+chắn\s+đậu|bao\s+điểm|hoàn\s+tiền|marathon/i.test(ca)) e.push('từ cấm')
      if (/https?:\/\/|www\.|\.vn(?![\p{L}\d])|\.com(?![\p{L}\d])/iu.test(ca.replace(/(https?:\/\/)?(www\.)?epixtoeic\.vn/gi, ''))) e.push('có link khác epixtoeic.vn')
      if (/làm\s+(ở|bên|tại|cho)\s+epix/i.test(ca)) e.push('giọng nhân viên')
      // Không dựng trải nghiệm: người đăng tự nhận đang học, dùng EPIX hoặc nhờ EPIX mà lên điểm
      if (/(^|[\s,.!?])(t|tui|tao|tớ|mình|em|e|mik)\s+(đang|đã|mới|vừa|hay|toàn|cũng|từng)?\s*(học|luyện|làm|dùng|xài|cày|ôn|test|thi thử)[^.!?\n]{0,45}epix/i.test(ca) || /(con|cái|trang)?\s*web\s+(đang\s+dùng|t\s+(đang\s+)?(dùng|học)|tui\s+(đang\s+)?(dùng|học))/i.test(ca)) e.push('tự nhận là người dùng EPIX')
      if (rep && !/epix/i.test(chu)) e.push('câu rep chưa nhắc EPIX')
      if (!rep && !/epixtoeic\.vn/i.test(bl)) e.push('bình luận đầu chưa có epixtoeic.vn')
      if (!rep && !anhCo.has(x?.anh)) e.push('ảnh không có trong kho')
      if (e.length) return loi.push({ muc: i + 1, loi: e })
      const m = rep ? 'R-' + link.match(LINK)[1] : 'E-' + createHash('md5').update(chu).digest('hex').slice(0, 12)
      if (ma.has(m) || rieng.has(m) || chuCo.has(chu) || (!rep && nguonCo.has(link))) return trung++
      ma.add(m); chuCo.add(chu); nguonCo.add(link)
      // Người đang ít nhất nhận trước, nên ba người luôn được chia đều
      const d = so[rep ? 'rep' : 'bai'], k = d.indexOf(Math.min(...d))
      while (chu3(stt) !== k) stt++
      d[k]++
      rows.push({ kenh: 'epix', ma: m, ngay_goi_y: vnToday(), stt: stt++, loai: rep ? 'rep' : (/^[a-z-]{2,20}$/.test(x.kieu || '') ? x.kieu : null), chu, binh_luan_dau: rep ? null : bl, anh: rep ? null : x.anh,
        nguon: link, tac_gia_goc: x.tac_gia ? String(x.tac_gia).slice(0, 60) : null, binh_luan_cheo: rep ? [{ trich: String(x.trich || '').slice(0, 600), dang_luc: String(x.dang_luc || '').slice(0, 40) }] : null })
    })
    if (!a.thu && rows.length) await q(sb.from('threads_kho_bai').insert(rows))
    console.log(JSON.stringify({ gui: list.length, them: a.thu ? 0 : rows.length, hop_le: rows.length, trung, loi, tinh_trang: nguoi.map((m, k) => `${m.name.split(' ').pop()}: ${so.bai[k]} bài, ${so.rep[k]} câu rep`).join(' · ') }, null, 1))
  } else if (cmd === 'market') {
    // Báo cáo đối thủ / thị trường cho cả team (1 bản mỗi ngày, ghi lại thì đè bản cùng ngày)
    if (!a.file) die('Cần --file market.json')
    const r = JSON.parse(readFileSync(a.file, 'utf8'))
    if (!r.summary) die('Cần "summary" (3–5 dòng tóm tắt)')
    if (!Array.isArray(r.competitors)) die('Cần "competitors": [{ name, url, posts, highlights, events, engagement }]')
    const row = { date: r.date || vnToday(), summary: r.summary, competitors: r.competitors, suggestions: r.suggestions || [] }
    await q(sb.from('market_reports').upsert(row, { onConflict: 'date' }))
    console.log(`OK: đã ghi báo cáo đối thủ ngày ${row.date} (${r.competitors.length} đối thủ).`)
  } else if (cmd === 'target-url') {
    // Thay link tạm (group#…) bằng link thật của bài. Trùng với dòng đã có link thật thì gộp: giữ dòng cũ, bỏ qua dòng tạm.
    if (!a.file) die('Cần --file urls.json')
    const items = JSON.parse(readFileSync(a.file, 'utf8'))
    let fixed = 0, merged = 0
    for (const it of items) {
      if (!it.from || !/^https:\/\/www\.facebook\.com\/groups\/.+\/(posts|permalink)\/\d+/.test(it.to || '')) die('Mỗi dòng cần "from" và "to" là link bài thật')
      const [row] = await q(sb.from('seed_targets').select('*').eq('url', it.from))
      if (!row) continue
      const [ex] = await q(sb.from('seed_targets').select('*').eq('url', it.to))
      if (!ex) { await q(sb.from('seed_targets').update({ url: it.to }).eq('id', row.id)); fixed++; continue }
      if (ex.status === 'new' || ex.status === 'taken') await q(sb.from('seed_targets').update({ date: row.date > ex.date ? row.date : ex.date }).eq('id', ex.id))
      await q(sb.from('seed_targets').update({ status: 'skipped' }).eq('id', row.id)); merged++
    }
    console.log(`OK: sửa link ${fixed} bài, gộp ${merged} bài trùng.`)
  } else if (cmd === 'target-text') {
    // Sửa nội dung bài (cột question) của cơ hội đã có theo url; không đụng trạng thái/người nhận
    if (!a.file) die('Cần --file texts.json')
    const items = JSON.parse(readFileSync(a.file, 'utf8'))
    let n = 0
    for (const t of items) {
      if (!t.url || !t.question) die('Mỗi dòng cần "url" và "question"')
      const r = await q(sb.from('seed_targets').update({ question: t.question }).eq('url', t.url).select('id'))
      n += r.length
    }
    console.log(`OK: đã sửa nội dung ${n}/${items.length} bài.`)
  } else {
    die('Lệnh không hợp lệ: ' + cmd + ' (xem: node scripts/bot.mjs help)')
  }
  await sb.auth.signOut()
}

main().catch((e) => die(e.message))
