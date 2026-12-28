import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api.js'
import { vnToday, addDays, rangeDays, ddmm, weekday } from '../lib/date.js'
import { useToast } from '../App.jsx'

// Số liệu EPIX theo ngày trên Cả đội (25/11 làm KPI đợt 26/11-05/12; 08/12 Thiện bỏ KPI, chỉ xem theo ngày).
// 28/12 Thiện mở lại KPI, chỉ cho user mới: 5.000 user từ 28/12/2026 đến hết 05/01/2027. Đổi đợt thì sửa hằng EPIX.
// Truy cập = lượt khách (visitors), user mới = tài khoản tạo trong ngày giờ VN, cách đếm giống báo cáo cổ đông.
// Số web do lịch tự động ghi vào epix_kpi_ngay; số group Thiện nhập tay ở đây.
export const EPIX = { tu: '2026-12-28', den: '2027-01-05', userMoi: 5000 }
const KENH = { zalo: 'Group Zalo', fb: 'Group Facebook' }
const fmt = (n) => (n == null ? '-' : Number(n).toLocaleString('vi-VN'))

// Biểu đồ cột 31 ngày như khung Doanh số: rê hoặc bấm cột là hiện số ngay (08/12)
const SO_EP = [{ k: 'truy_cap', ten: 'Truy cập' }, { k: 'user_moi', ten: 'User mới' }]
function BieuDoEpix({ rows, today }) {
  const [so, setSo] = useState('truy_cap')
  const [chon, setChon] = useState(null)
  const S = SO_EP.find((x) => x.k === so)
  const max = Math.max(1, ...rows.map((r) => r[so] || 0))
  const tong = rows.reduce((t, r) => t + (r[so] || 0), 0)
  const r = rows.find((x) => x.d === chon)
  return (
    <div className="ds-chart">
      <div className="ds-chart-h">
        <div className="seg inline ds-seg">
          {SO_EP.map((x) => <button key={x.k} className={so === x.k ? 'on' : ''} onClick={() => setSo(x.k)}>{x.ten}</button>)}
        </div>
        <span className="mini">31 ngày gần nhất · Tổng <b>{fmt(tong)}</b> {S.ten.toLowerCase()}</span>
      </div>
      <div className="ds-info">
        {r ? <><b>{weekday(r.d)} {ddmm(r.d)}{r.d === today ? ' (hôm nay, chưa hết ngày)' : ''}</b> · {fmt(r.truy_cap)} truy cập · {fmt(r.user_moi)} user mới</>
          : <span className="mini">Rê chuột hoặc bấm vào cột để xem số từng ngày</span>}
      </div>
      <div className="ds-bars" onMouseLeave={() => setChon(null)}>
        {rows.map((x) => (
          <div key={x.d} className={'ds-b' + (x.d === today ? ' now' : '') + (x.d === chon ? ' on' : '')} onMouseEnter={() => setChon(x.d)} onClick={() => setChon(x.d)}>
            <span className="ds-fill" style={{ height: x[so] ? Math.max(2, (x[so] / max) * 100) + '%' : 0 }} />
          </div>
        ))}
      </div>
      <div className="ds-axis">
        {rows.map((x, i) => <span key={x.d}>{(rows.length - 1 - i) % 5 === 0 ? ddmm(x.d) : ''}</span>)}
      </div>
    </div>
  )
}

// Thanh KPI kéo user của đợt. Chỉ tiêu hôm nay = phần còn thiếu tính tới hết hôm qua, chia đều cho số ngày còn lại.
function KpiUser({ web, today }) {
  const { tu, den, userMoi: goal } = EPIX
  if (today < tu) return null
  const days = rangeDays(tu, den), het = today > den
  const cong = (rows) => rows.reduce((t, r) => t + (r.user_moi || 0), 0)
  const trongDot = web.filter((r) => r.d >= tu && r.d <= den)
  const done = cong(trongDot), truoc = cong(trongDot.filter((r) => r.d < today))
  const homNay = done - truoc
  const idx = het ? days.length : days.indexOf(today) // số ngày đã trọn
  const conNgay = days.length - idx
  const canNay = het ? 0 : Math.ceil(Math.max(0, goal - truoc) / conNgay)
  const dat = done >= goal
  const cham = !dat && !het && idx > 0 && truoc < (goal * idx) / days.length
  const pct = Math.min(100, (done / goal) * 100)
  return (
    <div className="epx-kpi">
      <div className="epx-kpi-h">
        <b>KPI kéo user</b>
        <span className="mini">{ddmm(tu)} - hết {ddmm(den)} · {het ? 'đã hết đợt' : `ngày ${idx + 1}/${days.length}`}</span>
        {(dat || het || idx > 0) && <span className={'chip ' + (dat || !(cham || het) ? 'ok' : 'warn')}>{dat ? 'Đã đạt KPI' : het ? 'Chưa đạt' : cham ? 'Đang chậm' : 'Đúng tiến độ'}</span>}
      </div>
      <div className="v">{fmt(done)}<small> / {fmt(goal)} user mới</small></div>
      <div className="bar"><span style={{ width: pct + '%' }} /></div>
      <div className="sub">
        {!het && <>Hôm nay <b>{fmt(homNay)}</b>{!dat && <> / cần {fmt(canNay)}</>} · </>}
        {dat ? <>Vượt <b>{fmt(done - goal)}</b></> : <>Còn thiếu <b>{fmt(goal - done)}</b></>} · Đạt {pct.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
      </div>
    </div>
  )
}

export default function KpiEpix({ me }) {
  const notify = useToast()
  const today = vnToday()
  const isAdmin = me.role === 'admin'
  const [web, setWeb] = useState(null)
  const [grp, setGrp] = useState([])
  const [f, setF] = useState({ d: today, zalo: '', fb: '' })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      api.sb.from('epix_kpi_ngay').select('d,truy_cap,user_moi,cap_nhat').order('d'),
      api.sb.from('epix_group_ngay').select('d,kenh,so_tv').order('d'),
    ])
    if (a.error || b.error) { setWeb(false); return }
    setWeb(a.data); setGrp(b.data)
  }, [])
  useEffect(() => { load() }, [load])

  if (web === null) return null
  if (web === false) return <section className="card"><div className="card-h"><h2>Số liệu EPIX theo ngày</h2></div><p className="empty">Chưa tải được số EPIX. Thử tải lại trang.</p></section>

  // 08/12 (Thiện chốt): bỏ KPI đợt, chỉ xem số theo ngày. Bảng 14 ngày gần nhất.
  const days = rangeDays(addDays(today, -13), today).reverse()
  const yday = addDays(today, -1)
  const rowOf = (d) => web.find((r) => r.d === d)
  const val = (d, k) => rowOf(d)?.[k] ?? 0
  const bay = rangeDays(addDays(today, -7), yday) // 7 ngày trọn gần nhất, không tính hôm nay
  const tb7 = (k) => Math.round(bay.reduce((t, d) => t + val(d, k), 0) / bay.length)
  const sum = (k) => days.reduce((t, d) => t + val(d, k), 0)
  const lastUpd = web.reduce((m, r) => (r.cap_nhat > m ? r.cap_nhat : m), '')
  const lastOf = (kenh) => [...grp].reverse().find((g) => g.kenh === kenh && g.d <= today)
  const prevOf = (kenh, d) => [...grp].reverse().find((g) => g.kenh === kenh && g.d < d)

  const webItem = (k, label) => {
    const h = val(today, k), q = val(yday, k), tb = tb7(k)
    return (
      <div className="epx-item" key={k}>
        <div className="lbl">{label} hôm nay</div>
        <div className="v">{fmt(h)}</div>
        <div className="sub">Hôm qua <b>{fmt(q)}</b> · TB 7 ngày <b>{fmt(tb)}</b></div>
      </div>
    )
  }

  const grpItem = (kenh) => {
    const last = lastOf(kenh)
    const prev = last && prevOf(kenh, last.d)
    const diff = last && prev ? last.so_tv - prev.so_tv : null
    return (
      <div className="epx-item" key={kenh}>
        <div className="lbl">{KENH[kenh]}</div>
        <div className="v">{fmt(last?.so_tv)}<small> thành viên</small></div>
        <div className="sub">
          {last ? <>Số ngày {ddmm(last.d)}{diff != null && <> · <b>{diff >= 0 ? '+' : ''}{fmt(diff)}</b> so với {ddmm(prev.d)}</>}</> : 'Chưa nhập số'}
        </div>
      </div>
    )
  }

  const save = async () => {
    const rows = ['zalo', 'fb'].filter((k) => String(f[k]).trim() !== '').map((k) => ({ d: f.d, kenh: k, so_tv: Number(f[k]), member_id: me.id, luc: new Date().toISOString() }))
    if (!rows.length) return notify('Nhập ít nhất một số thành viên', true)
    if (rows.some((r) => !Number.isInteger(r.so_tv) || r.so_tv < 0)) return notify('Số thành viên phải là số nguyên, không âm', true)
    if (!f.d || f.d > today) return notify('Chọn ngày từ hôm nay trở về trước', true)
    setBusy(true)
    const { error } = await api.sb.from('epix_group_ngay').upsert(rows, { onConflict: 'd,kenh' })
    setBusy(false)
    if (error) return notify(error.message, true)
    notify('Đã lưu số thành viên group'); setF({ ...f, zalo: '', fb: '' }); load()
  }

  const grpOn = (d, k) => grp.find((g) => g.d === d && g.kenh === k)?.so_tv

  return (
    <section className="card epx">
      <div className="card-h">
        <h2>Số liệu EPIX theo ngày</h2>
        <span className="count sub">{weekday(today)} {ddmm(today)}</span>
      </div>
      <KpiUser web={web} today={today} />
      <div className="epx-grid">
        {webItem('truy_cap', 'Lượt truy cập web')}
        {webItem('user_moi', 'User mới')}
        {grpItem('zalo')}
        {grpItem('fb')}
      </div>
      <BieuDoEpix rows={rangeDays(addDays(today, -30), today).map((d) => ({ d, truy_cap: val(d, 'truy_cap'), user_moi: val(d, 'user_moi') }))} today={today} />
      <p className="mini epx-note">Số web lấy từ thống kê web EPIX, cách đếm giống báo cáo cổ đông, tự cập nhật vài lần mỗi ngày{lastUpd ? `, lần gần nhất ${new Date(lastUpd).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : ''}.</p>

      {isAdmin && (
        <div className="epx-form">
          <b>Nhập số thành viên group</b>
          <div className="epx-fields">
            <label>Ngày<input className="input" type="date" value={f.d} max={today} onChange={(e) => setF({ ...f, d: e.target.value })} /></label>
            <label>Group Zalo<input className="input" inputMode="numeric" placeholder={lastOf('zalo')?.so_tv ?? 'VD 450'} value={f.zalo} onChange={(e) => setF({ ...f, zalo: e.target.value.replace(/\D/g, '') })} /></label>
            <label>Group Facebook<input className="input" inputMode="numeric" placeholder={lastOf('fb')?.so_tv ?? 'VD 520'} value={f.fb} onChange={(e) => setF({ ...f, fb: e.target.value.replace(/\D/g, '') })} /></label>
            <button className="btn" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
          </div>
        </div>
      )}

      <details className="more">
        <summary>Bảng 14 ngày gần nhất</summary>
        <div className="epx-tbl">
          <table>
            <thead><tr><th>Ngày</th><th className="n">Truy cập</th><th className="n">User mới</th><th className="n">Zalo</th><th className="n">Facebook</th></tr></thead>
            <tbody>
              {days.map((d) => (
                <tr key={d} className={d === today ? 'now' : ''}>
                  <td>{weekday(d)} {ddmm(d)}</td>
                  <td className="n">{fmt(val(d, 'truy_cap'))}</td>
                  <td className="n">{fmt(val(d, 'user_moi'))}</td>
                  <td className="n">{fmt(grpOn(d, 'zalo')).replace(/^-$/, '')}</td>
                  <td className="n">{fmt(grpOn(d, 'fb')).replace(/^-$/, '')}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td>Cộng 14 ngày</td><td className="n">{fmt(sum('truy_cap'))}</td><td className="n">{fmt(sum('user_moi'))}</td><td /><td /></tr></tfoot>
          </table>
        </div>
      </details>
    </section>
  )
}
