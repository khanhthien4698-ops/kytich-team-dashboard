import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/api.js'
import { useToast } from '../App.jsx'
import { AnhBam, useAnhUrls, useTaiAnh } from './AnhKho.jsx'

// Muse ghi tên ảnh trong Kho anh EPIX; nhiều ảnh thì ngăn bằng dấu ;
const tach = (s) => String(s || '').split(';').map((t) => t.trim()).filter(Boolean)

// Threads riêng của Thiện (28/12): Muse nạp bài để Thiện tự đăng và bài người khác kèm câu trả lời soạn sẵn.
// Bảng threads_rieng (SQL 030), RLS chỉ Thiện đọc được, nhân viên không thấy.
const MUC = { rep: 'Cần rep', bai: 'Bài tao đăng' }

export default function ThreadsCuaTao() {
  const notify = useToast()
  const [loai, setLoai] = useState('rep')
  const [ds, setDs] = useState(undefined) // undefined: đang tải, false: chưa có bảng
  const [dem, setDem] = useState({})

  const tai = useCallback(async () => {
    const lay = (l) => sb.from('threads_rieng').select('*', { count: 'exact' }).eq('loai', l).eq('trang_thai', 'moi').order('created_at', { ascending: false }).limit(100)
    const [r, b] = await Promise.all([lay('rep'), lay('bai')])
    const err = r.error || b.error
    if (err) {
      if (/schema cache|does not exist/i.test(err.message)) return setDs(false)
      notify(err.message, true)
      return setDs({ rep: [], bai: [] })
    }
    setDs({ rep: r.data, bai: b.data })
    setDem({ rep: r.count, bai: b.count })
  }, [notify])
  useEffect(() => { tai() }, [tai])

  const chep = (text) => navigator.clipboard.writeText(text).then(() => notify('Đã chép'), () => notify('Không chép được', true))
  const danhDau = async (id, trang_thai) => {
    const { error } = await sb.from('threads_rieng').update({ trang_thai, xong_luc: new Date().toISOString() }).eq('id', id)
    if (error) return notify(error.message, true)
    tai()
  }

  const list = ds ? ds[loai] : []
  const taiAnh = useTaiAnh()
  const urls = useAnhUrls(list.flatMap((x) => [...tach(x.anh), ...tach(x.anh_bl)]))
  const hinh = (s) => tach(s).some((n) => urls[n]) && <div className="th-anh">{tach(s).map((n) => <AnhBam key={n} name={n} url={urls[n]} onTai={taiAnh} />)}</div>
  return (
    <section className="card">
      <div className="seg" style={{ marginBottom: 10 }}>
        {Object.entries(MUC).map(([k, ten]) => (
          <button key={k} className={loai === k ? 'on' : ''} onClick={() => setLoai(k)}>{ten} <span className="count">{dem[k] ?? 0}</span></button>
        ))}
      </div>
      {ds === undefined && <p className="empty">Đang tải...</p>}
      {ds === false && <p className="empty">Chưa có bảng dữ liệu. Chạy supabase/030_threads_rieng.sql xong là dùng được.</p>}
      {ds && list.length === 0 && <p className="empty">Chưa có gì. Muse nạp xong là hiện ở đây.</p>}
      <div className="th-list">
        {list.map((x) => (
          <div key={x.id} className="th-item">
            <div className="th-top">
              {x.tac_gia && <span className="chip">@{x.tac_gia}</span>}
              {x.dang_luc && <span className="mini">{x.dang_luc}</span>}
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 10, alignItems: 'center' }}>
                <button className="btn ghost sm" onClick={() => chep(x.chu)}>Chép</button>
                {tach(x.anh).map((n, i) => <button key={n} className="btn ghost sm" onClick={() => taiAnh(n)}>Tải ảnh{i ? ' ' + (i + 1) : ''}</button>)}
                {x.link && <a href={x.link} target="_blank" rel="noreferrer">{loai === 'rep' ? 'Mở bài' : 'Bài gốc'} ↗</a>}
                <button className="btn sm" onClick={() => danhDau(x.id, 'xong')}>{loai === 'rep' ? 'Đã rep' : 'Đã đăng'}</button>
                <button className="btn ghost sm" onClick={() => danhDau(x.id, 'bo')}>Bỏ</button>
              </span>
            </div>
            {x.trich && <div className="mini" style={{ margin: '4px 0' }}>Bài họ: {x.trich}</div>}
            <div className="th-text open">{x.chu}</div>
            {hinh(x.anh)}
            {x.binh_luan_dau && (
              <div className="th-reply"><b>Bình luận đầu:</b> {x.binh_luan_dau} <button className="btn ghost sm" onClick={() => chep(x.binh_luan_dau)}>Chép</button>{tach(x.anh_bl).map((n) => <button key={n} className="btn ghost sm" onClick={() => taiAnh(n)}>Tải ảnh bình luận</button>)}</div>
            )}
            {hinh(x.anh_bl)}
          </div>
        ))}
      </div>
    </section>
  )
}
