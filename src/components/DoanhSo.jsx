import { useCallback, useEffect, useMemo, useState } from 'react'
import * as api from '../lib/api.js'

// Doanh số Kỳ Tích + EPIX trên Cả đội (Thiện chốt 07/12/2026: cả team xem, gần như realtime, trình bày giống trang cổ đông).
// Số lấy qua function doanh-so (chỉ số tổng theo ngày + KPI, không chi phí, không khách hàng), tự tải lại mỗi 90 giây.
// Công thức giống tab Tổng quan và KPI tháng của trang cổ đông.
const TAI_LAI = 90_000
const vnd = (n) => (n == null || !isFinite(n) ? '-' : Math.round(n).toLocaleString('vi-VN') + 'đ')
const num = (n) => (n == null || !isFinite(n) ? '-' : Math.round(n).toLocaleString('vi-VN'))
const pct = (x) => (x == null || !isFinite(x) ? '-' : (Math.round(x * 1000) / 10).toLocaleString('vi-VN') + '%')
const trieu = (n) => (Math.round(n / 1e5) / 10).toLocaleString('vi-VN') + 'tr'
const dm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7)
const gio = (iso) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }) : '')
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const thu = (d) => THU[new Date(d + 'T00:00:00Z').getUTCDay()]

const SO = [
  { k: 'dt', ten: 'Doanh thu', fmt: vnd, nho: trieu },
  { k: 'n', ten: 'Số đơn', fmt: (v) => num(v) + ' đơn', nho: num },
  { k: 'nu', ten: 'User mới', fmt: (v) => num(v) + ' user', nho: num },
  { k: 'tc', ten: 'Truy cập', fmt: (v) => num(v) + ' lượt', nho: num },
]

function Card({ lab, val, note, cls }) {
  return (
    <div className="ds-card">
      <div className="lab">{lab}</div>
      <div className={'val' + (cls ? ' ' + cls : '')}>{val}</div>
      {note && <div className="note">{note}</div>}
    </div>
  )
}

function tinh(x, today) {
  const rows = x.ngay
  const M = today.slice(0, 7)
  const thang = rows.filter((r) => r.d.startsWith(M))
  const truoc = rows.filter((r) => !r.d.startsWith(M))
  const dayN = Number(today.slice(8, 10))
  const daysM = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)).getUTCDate()
  const sum = (a, k) => a.reduce((t, r) => t + (Number(r[k]) || 0), 0)
  const revM = sum(thang, 'dt'), ordM = sum(thang, 'n'), nuM = sum(thang, 'nu')
  const full = thang.filter((r) => r.d !== today)
  const revPerDay = full.length ? sum(full, 'dt') / full.length : 0
  const projRev = dayN ? (revM / dayN) * daysM : 0
  const hn = rows.find((r) => r.d === today) || { dt: 0, n: 0, nu: 0, tc: null }
  const hq = rows[rows.length - 2] || { dt: 0, n: 0, nu: 0, tc: null }
  const k = { kpi: x.kpi }
  if (x.kpi) {
    const KPI = x.kpi
    k.daysLeft = Math.max(daysM - dayN, 1)
    k.done = revM / KPI
    k.remaining = Math.max(KPI - revM, 0)
    k.rateNow = dayN ? revM / dayN : 0
    k.needPerDay = k.remaining / k.daysLeft
    k.mult = k.rateNow ? k.needPerDay / k.rateNow : null
    const prevTot = sum(truoc, 'dt')
    const prevCum = sum(truoc.filter((r) => Number(r.d.slice(8, 10)) <= dayN), 'dt')
    k.paceExp = prevTot ? prevCum / prevTot : dayN / daysM
    k.onPace = revM / (KPI * k.paceExp)
    k.prevM = truoc[0]?.d.slice(5, 7)
  }
  return { M, thang, dayN, daysM, revM, ordM, nuM, revPerDay, projRev, hn, hq, k }
}

function BieuDo({ rows, today }) {
  const [so, setSo] = useState('dt')
  const [chon, setChon] = useState(null)
  const S = SO.find((s) => s.k === so)
  const co = rows.filter((r) => r[so] != null)
  const max = Math.max(1, ...co.map((r) => r[so]))
  const tong = co.reduce((t, r) => t + (r[so] || 0), 0)
  const r = rows.find((x) => x.d === chon) || null
  return (
    <div className="ds-chart">
      <div className="ds-chart-h">
        <div className="seg inline ds-seg">
          {SO.map((s) => <button key={s.k} className={so === s.k ? 'on' : ''} onClick={() => setSo(s.k)}>{s.ten}</button>)}
        </div>
        <span className="mini">31 ngày gần nhất · Tổng <b>{S.fmt(tong)}</b></span>
      </div>
      <div className="ds-info">
        {r ? <><b>{thu(r.d)} {dm(r.d)}{r.d === today ? ' (hôm nay, chưa hết ngày)' : ''}</b> · {vnd(r.dt)} · {num(r.n)} đơn · {num(r.nu)} user mới{r.tc != null ? ` · ${num(r.tc)} truy cập` : ''}</>
          : <span className="mini">Rê chuột hoặc bấm vào cột để xem số từng ngày</span>}
      </div>
      <div className="ds-bars" onMouseLeave={() => setChon(null)}>
        {rows.map((x) => (
          <div key={x.d} className={'ds-b' + (x.d === today ? ' now' : '') + (x.d === chon ? ' on' : '')}
            onMouseEnter={() => setChon(x.d)} onClick={() => setChon(x.d)}>
            <span className="ds-fill" style={{ height: x[so] ? Math.max(2, (x[so] / max) * 100) + '%' : 0 }} />
          </div>
        ))}
      </div>
      <div className="ds-axis">
        {rows.map((x, i) => <span key={x.d}>{(rows.length - 1 - i) % 5 === 0 ? dm(x.d) : ''}</span>)}
      </div>
    </div>
  )
}

function Khoi({ ten, x, today }) {
  const t = useMemo(() => (x && !x.loi ? tinh(x, today) : null), [x, today])
  if (!x) return null
  if (x.loi) return (
    <div className="ds-brand">
      <h3>{ten}</h3>
      <p className="empty">{x.loi}</p>
    </div>
  )
  const { k } = t
  const feas = k.mult == null ? '' : k.mult <= 1.3 ? <><b className="pos">Khả thi</b> nếu giữ đà và nhích nhẹ.</>
    : k.mult <= 2 ? <><b>Căng nhưng với được</b>, cần tăng tốc ×{k.mult.toFixed(1)}.</>
    : <><b className="neg">Rất khó với đà hiện tại</b>, cần ×{k.mult.toFixed(1)} mỗi ngày còn lại.</>
  return (
    <div className="ds-brand">
      <h3>{ten}</h3>
      {k.kpi ? (
        <>
          <div className="ds-insight">
            KPI tháng {t.M.slice(5)}: <b>{vnd(k.kpi)}</b>. Đã đạt <b>{pct(k.done)}</b> ({vnd(t.revM)}) sau {t.dayN}/{t.daysM} ngày.
            {' '}Theo nhịp tháng {k.prevM}, tới ngày này thường đạt <b>{pct(k.paceExp)}</b> tháng, đang chạy ở <b className={k.onPace >= 1 ? 'pos' : 'neg'}>{pct(k.onPace)} nhịp</b>. {feas}
          </div>
          <div className="ds-row ds-hero">
            <Card lab="KPI tháng" val={vnd(k.kpi)} note="mục tiêu công ty đặt" />
            <Card lab="Thực đạt" val={vnd(t.revM)} note={`${pct(k.done)} KPI · ${t.dayN}/${t.daysM} ngày`} cls={k.onPace >= 1 ? 'pos' : 'neg'} />
            <Card lab="Còn thiếu" val={vnd(k.remaining)} note={`${k.daysLeft} ngày còn lại`} />
            <Card lab="Cần / ngày từ giờ" val={vnd(k.needPerDay)} note={k.mult ? `×${k.mult.toFixed(1)} nhịp hiện tại (${vnd(k.rateNow)}/ngày)` : ''} cls={k.mult && k.mult > 2 ? 'neg' : ''} />
          </div>
          <div className="ds-fn">
            <div className="ds-fn-row"><div className="ds-fn-lab">Nhịp chuẩn</div>
              <div className="ds-fn-track"><div className="ds-fn-fill grey" style={{ width: Math.min(k.paceExp * 100, 100) + '%' }}>{pct(k.paceExp)}</div></div>
              <div className="ds-fn-side">mức đúng nhịp tới hôm nay</div></div>
            <div className="ds-fn-row"><div className="ds-fn-lab">Đang ở</div>
              <div className="ds-fn-track"><div className="ds-fn-fill" style={{ width: Math.min(k.done * 100, 100) + '%' }}>{pct(k.done)}</div></div>
              <div className="ds-fn-side">{k.onPace >= 1 ? <b className="pos">trước nhịp</b> : <b className="neg">sau nhịp</b>}</div></div>
          </div>
        </>
      ) : <div className="ds-insight">Chưa đặt KPI cho tháng {t.M.slice(5)}.</div>}
      <div className="ds-row">
        <Card lab="Doanh thu hôm nay" val={vnd(t.hn.dt)} note={`${num(t.hn.n)} đơn · hôm qua ${vnd(t.hq.dt)} · ${num(t.hq.n)} đơn`} />
        <Card lab="Doanh số TB / ngày" val={vnd(t.revPerDay)} note="tháng này, đã loại hôm nay" />
        <Card lab={`Dự kiến hết tháng ${t.M.slice(5)}`} val={vnd(t.projRev)} note={`theo nhịp hiện tại · ${num(t.ordM)} đơn tới nay`} />
        <Card lab="User mới hôm nay" val={num(t.hn.nu)} note={`hôm qua ${num(t.hq.nu)} · tháng này ${num(t.nuM)}${t.hn.tc != null ? ` · truy cập hôm nay ${num(t.hn.tc)}` : ''}`} />
      </div>
      <BieuDo rows={x.ngay.slice(-31)} today={today} />
    </div>
  )
}

export default function DoanhSo() {
  const [d, setD] = useState(null)
  const load = useCallback(async () => {
    try {
      if (!api.sb?.functions) { setD({ loi: 'Bản thử không có số doanh số.' }); return }
      const { data, error } = await api.sb.functions.invoke('doanh-so', { method: 'POST', body: {} })
      if (error) throw error
      setD(data)
    } catch (e) {
      setD((cu) => (cu && !cu.loi ? { ...cu, cu: true } : { loi: 'Chưa tải được số doanh số. Thử tải lại trang.' }))
    }
  }, [])
  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, TAI_LAI)
    const onShow = () => { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', onShow)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onShow) }
  }, [load])

  if (d === null) return null
  return (
    <section className="card">
      <div className="card-h">
        <h2>Doanh số</h2>
        {d.luc && <span className="mini">Cập nhật {gio(d.luc)}{d.cu ? ' · mất kết nối, đang hiện số cũ' : ' · tự làm mới mỗi 1,5 phút'}</span>}
      </div>
      {d.loi ? <p className="empty">{d.loi}</p> : (
        <>
          <Khoi ten="Kỳ Tích" x={d.kytich} today={d.ngay} />
          <Khoi ten="EPIX" x={d.epix} today={d.ngay} />
        </>
      )}
    </section>
  )
}
