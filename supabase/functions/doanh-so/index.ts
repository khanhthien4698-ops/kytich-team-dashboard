// doanh-so: số doanh số Kỳ Tích + EPIX cho trang Cả đội (Thiện chốt 07/12/2026: cả team xem, gần như realtime).
// Chỉ thành viên đang hoạt động của dashboard gọi được (gửi kèm phiên đăng nhập). Trả về số tổng, KHÔNG trả
// chi phí, quỹ, công nợ, khách hàng. Đọc lại đúng hàm số liệu mà báo cổ đông đang dùng, không sửa gì DB 2 web.
//   Kỳ Tích: rpc muse_so_lieu_co_dong (header x-cong-key = secret KT_CONG_KEY, đã có sẵn).
//   EPIX   : rpc finance_report (p_token = secret EPIX_CO_DONG_TOKEN, mã trong link trang cổ đông EPIX ?co=epix&t=...).
// Kết quả giữ 60 giây trong bộ nhớ để nhiều người mở cùng lúc không gọi DB web liên tục.
// Deploy: Supabase → Edge Functions → Deploy new function → tên "doanh-so" → dán file này → BẬT "Verify JWT".
import { createClient } from 'npm:@supabase/supabase-js@2'
const V = 'doanh-so 2026-12-07b'
const URL = Deno.env.get('SUPABASE_URL')!
const admin = createClient(URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const KT = {
  url: 'https://bacoamhbatqpxatrrflz.supabase.co',
  anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJhY29hbWhiYXRxcHhhdHJyZmx6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxMTgyODgsImV4cCI6MjA4ODY5NDI4OH0.BcFLY1mFlFxCK7E0E89iLlh4am3mEXkbYZaFJ4O_mpw', // anon key công khai web Kỳ Tích
}
const EPIX = { url: 'https://funjinwhlamyyhhgjrfj.supabase.co', anon: 'sb_publishable_efwYeRsjQ6u2QGnKFFmL1g_PyuWM7Xf' } // key công khai web EPIX

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } })

const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
const addDays = (d: string, n: number) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }

async function rpc(base: { url: string; anon: string }, fn: string, body: unknown, extra: Record<string, string> = {}) {
  const r = await fetch(`${base.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: base.anon, Authorization: `Bearer ${base.anon}`, 'Content-Type': 'application/json', ...extra },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`${fn} ${r.status}: ${(await r.text()).slice(0, 150)}`)
  return await r.json()
}

type Row = { d: string; n?: number; dt?: number }
// KPI Thiện đặt cho dashboard (ưu tiên hơn số trên trang cổ đông). Thiện chốt 07/12/2026: Kỳ Tích tháng 12 = 270tr.
const KPI_TAY: Record<string, Record<string, number>> = { kytich: { '2026-12': 270_000_000 }, epix: {} }
// Rút gọn báo cáo: chỉ số tổng theo ngày từ đầu tháng trước tới hôm nay + KPI tháng này. Trang tự tính phần còn lại.
function tom(j: Record<string, any>, today: string, cty: string) {
  const M = today.slice(0, 7)
  const tu = addDays(M + '-01', -1).slice(0, 7) + '-01'
  const map = (arr: Row[] | undefined, k: 'n' | 'dt') => {
    const o: Record<string, number> = {}
    for (const x of arr ?? []) if (x?.d) o[x.d] = Number(x[k] ?? 0)
    return o
  }
  const dt = map(j.daily, 'dt'), don = map(j.daily, 'n'), nu = map(j.new_users, 'n'), tc = map(j.traffic_daily, 'n')
  const ngay = []
  for (let d = tu; d <= today; d = addDays(d, 1)) ngay.push({ d, dt: dt[d] ?? 0, n: don[d] ?? 0, nu: nu[d] ?? 0, tc: tc[d] ?? null })
  const kpi = KPI_TAY[cty]?.[M] ?? (Number(j.settings?.['kpi_' + M.replace('-', '')] ?? 0) || null)
  return { kpi, ngay }
}

let cache: { at: number; body: unknown } | null = null

async function layHet() {
  const today = vnToday()
  const loiCua = (e: unknown) => (e instanceof Error ? e.message : String(e))
  const kt = await rpc(KT, 'muse_so_lieu_co_dong', {}, { 'x-cong-key': Deno.env.get('KT_CONG_KEY') ?? '' })
    .then((j) => tom(j, today, 'kytich')).catch((e) => ({ loi: 'Chưa lấy được số Kỳ Tích: ' + loiCua(e) }))
  const tk = Deno.env.get('EPIX_CO_DONG_TOKEN')
  const ep = !tk
    ? { loi: 'Chưa nối số EPIX (thiếu mã trang cổ đông EPIX)' }
    : await rpc(EPIX, 'finance_report', { p_token: tk }).then((j) => tom(j, today, 'epix')).catch((e) => ({ loi: 'Chưa lấy được số EPIX: ' + loiCua(e) }))
  return { v: V, luc: new Date().toISOString(), ngay: today, kytich: kt, epix: ep }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) return out({ v: V, loi: 'Cần đăng nhập' }, 401)
  const { data: u, error } = await admin.auth.getUser(jwt)
  if (error || !u?.user?.email) return out({ v: V, loi: 'Cần đăng nhập' }, 401)
  const { data: m } = await admin.from('members').select('id,active').eq('login_email', u.user.email.toLowerCase()).maybeSingle()
  if (!m?.active) return out({ v: V, loi: 'Tài khoản không có quyền xem' }, 403)
  if (!cache || Date.now() - cache.at > 60_000) cache = { at: Date.now(), body: await layHet() }
  return out(cache.body)
})
