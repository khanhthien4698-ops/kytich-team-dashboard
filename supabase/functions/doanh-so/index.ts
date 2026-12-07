// doanh-so: số doanh số Kỳ Tích + EPIX cho trang Cả đội (Thiện chốt 07/12/2026: cả team xem, gần như realtime).
// Chỉ thành viên đang hoạt động của dashboard gọi được (gửi kèm phiên đăng nhập). Trả về số tổng, KHÔNG trả
// chi phí, quỹ, công nợ, khách hàng. Đọc lại đúng hàm số liệu mà báo cổ đông đang dùng, không sửa gì DB 2 web.
//   Kỳ Tích: rpc muse_so_lieu_co_dong (header x-cong-key = secret KT_CONG_KEY, đã có sẵn).
//   EPIX   : rpc finance_report (p_token = secret EPIX_CO_DONG_TOKEN, mã trong link trang cổ đông EPIX ?co=epix&t=...).
// Kết quả giữ 60 giây trong bộ nhớ để nhiều người mở cùng lúc không gọi DB web liên tục.
// Deploy: Supabase → Edge Functions → Deploy new function → tên "doanh-so" → dán file này → BẬT "Verify JWT".
import { createClient } from 'npm:@supabase/supabase-js@2'
const V = 'doanh-so 2026-12-07a'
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
// Rút gọn báo cáo: chỉ số tổng theo ngày + KPI tháng
function tom(j: Record<string, any>, today: string) {
  const M = today.slice(0, 7)
  const [yy, mm] = M.split('-').map(Number)
  const dim = new Date(Date.UTC(yy, mm, 0)).getUTCDate()
  const ngay = Number(today.slice(8, 10))
  const daily: Row[] = (j.daily ?? []).filter((x: Row) => x?.d)
  const of = (arr: Row[] | undefined, d: string, k: 'n' | 'dt') => Number((arr ?? []).find((x) => x.d === d)?.[k] ?? 0)
  const thang = daily.filter((x) => x.d.startsWith(M) && x.d <= today)
  const luyKe = thang.reduce((t, x) => t + Number(x.dt || 0), 0)
  const donThang = thang.reduce((t, x) => t + Number(x.n || 0), 0)
  const homQua = addDays(today, -1)
  const truocHomNay = thang.filter((x) => x.d < today).reduce((t, x) => t + Number(x.dt || 0), 0)
  const soNgayTron = ngay - 1 // ngày đã trọn trong tháng (tới hết hôm qua)
  const kpi = Number(j.settings?.['kpi_' + M.replace('-', '')] ?? 0) || null
  const conLai = kpi ? Math.max(0, kpi - luyKe) : null
  const soNgayCon = dim - ngay + 1 // tính cả hôm nay
  // 7 ngày gần nhất (không gồm hôm nay) để vẽ cột nhỏ
  const bay = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7)).map((d) => ({ d, dt: of(daily, d, 'dt'), n: of(daily, d, 'n') }))
  return {
    hom_nay: { dt: of(daily, today, 'dt'), don: of(daily, today, 'n'), user_moi: of(j.new_users, today, 'n'), truy_cap: of(j.traffic_daily, today, 'n') },
    hom_qua: { dt: of(daily, homQua, 'dt'), don: of(daily, homQua, 'n'), user_moi: of(j.new_users, homQua, 'n'), truy_cap: of(j.traffic_daily, homQua, 'n') },
    thang: {
      m: M, luy_ke: luyKe, don: donThang,
      tb_ngay: soNgayTron > 0 ? Math.round(truocHomNay / soNgayTron) : null,
      kpi, pct: kpi ? Math.round((luyKe / kpi) * 1000) / 10 : null,
      can_moi_ngay: kpi && soNgayCon > 0 ? Math.ceil((conLai as number) / soNgayCon) : null,
      so_ngay_con: soNgayCon, du_kien: soNgayTron > 0 ? Math.round((truocHomNay / soNgayTron) * dim) : null,
    },
    bay_ngay: bay,
  }
}

let cache: { at: number; body: unknown } | null = null

async function layHet() {
  const today = vnToday()
  const loiCua = (e: unknown) => (e instanceof Error ? e.message : String(e))
  const kt = await rpc(KT, 'muse_so_lieu_co_dong', {}, { 'x-cong-key': Deno.env.get('KT_CONG_KEY') ?? '' })
    .then((j) => tom(j, today)).catch((e) => ({ loi: 'Chưa lấy được số Kỳ Tích: ' + loiCua(e) }))
  const tk = Deno.env.get('EPIX_CO_DONG_TOKEN')
  const ep = !tk
    ? { loi: 'Chưa nối số EPIX (thiếu mã trang cổ đông EPIX)' }
    : await rpc(EPIX, 'finance_report', { p_token: tk }).then((j) => tom(j, today)).catch((e) => ({ loi: 'Chưa lấy được số EPIX: ' + loiCua(e) }))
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
