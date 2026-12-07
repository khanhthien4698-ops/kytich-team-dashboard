import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api.js'
import { ddmm } from '../lib/date.js'

// Doanh số Kỳ Tích + EPIX trên Cả đội (Thiện chốt 07/12/2026: cả team xem, gần như realtime).
// Số lấy qua function doanh-so (chỉ số tổng, không chi phí, không khách hàng), tự tải lại mỗi 90 giây.
const TAI_LAI = 90_000
const tien = (n) => (n == null ? '-' : Math.round(n).toLocaleString('vi-VN') + 'đ')
const trieu = (n) => (n == null ? '-' : (Math.round(n / 1e5) / 10).toLocaleString('vi-VN') + 'tr')
const so = (n) => (n == null ? '-' : Number(n).toLocaleString('vi-VN'))
const gio = (iso) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }) : '')

function Khoi({ ten, x }) {
  if (!x) return null
  if (x.loi) return (
    <div className="ds-brand">
      <h3>{ten}</h3>
      <p className="empty">{x.loi}</p>
    </div>
  )
  const { hom_nay: h, hom_qua: q, thang: t, bay_ngay: b } = x
  const max = Math.max(1, ...b.map((r) => r.dt))
  const pct = t.pct == null ? null : Math.min(100, t.pct)
  return (
    <div className="ds-brand">
      <h3>{ten}</h3>
      <div className="epx-grid">
        <div className="epx-item">
          <div className="lbl">Hôm nay</div>
          <div className="v">{trieu(h.dt)}<small> · {so(h.don)} đơn</small></div>
          <div className="mini">Hôm qua {trieu(q.dt)} · {so(q.don)} đơn</div>
        </div>
        <div className="epx-item">
          <div className="lbl">Tháng {t.m.slice(5)} cộng dồn</div>
          <div className="v">{trieu(t.luy_ke)}<small> · {so(t.don)} đơn</small></div>
          <div className="mini">Trung bình {t.tb_ngay == null ? '-' : trieu(t.tb_ngay)}/ngày</div>
        </div>
        <div className="epx-item">
          <div className="lbl">KPI tháng</div>
          {t.kpi ? (
            <>
              <div className="v">{t.pct}%<small> / {trieu(t.kpi)}</small></div>
              <div className={'bar' + (pct >= 100 ? ' full' : '')}><span style={{ width: pct + '%' }} /></div>
              <div className="mini">{t.luy_ke >= t.kpi ? 'Đã đạt KPI' : `Cần ${trieu(t.can_moi_ngay)}/ngày trong ${t.so_ngay_con} ngày còn lại`}</div>
            </>
          ) : (
            <>
              <div className="v"><small>Chưa đặt KPI</small></div>
              <div className="mini">Theo đà hiện tại cả tháng khoảng {trieu(t.du_kien)}</div>
            </>
          )}
        </div>
        <div className="epx-item">
          <div className="lbl">User mới · truy cập hôm nay</div>
          <div className="v">{so(h.user_moi)}<small> · {so(h.truy_cap)}</small></div>
          <div className="mini">Hôm qua {so(q.user_moi)} · {so(q.truy_cap)}</div>
        </div>
      </div>
      <div className="ds-cols" title="Doanh số 7 ngày gần nhất">
        {b.map((r) => (
          <div key={r.d} className="ds-col" title={`${ddmm(r.d)}: ${tien(r.dt)} · ${so(r.n)} đơn`}>
            <span className="ds-val">{trieu(r.dt)}</span>
            <span className="ds-bar" style={{ height: Math.max(3, Math.round((r.dt / max) * 56)) + 'px' }} />
            <span className="ds-d">{ddmm(r.d)}</span>
          </div>
        ))}
      </div>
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
          <Khoi ten="Kỳ Tích" x={d.kytich} />
          <Khoi ten="EPIX" x={d.epix} />
        </>
      )}
    </section>
  )
}
