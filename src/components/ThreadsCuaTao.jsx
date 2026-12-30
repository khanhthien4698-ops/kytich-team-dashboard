import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/api.js'
import { useToast } from '../App.jsx'
import { AnhBam, useAnhUrls, useTaiAnh } from './AnhKho.jsx'

// Muse ghi tên ảnh trong Kho anh EPIX; nhiều ảnh thì ngăn bằng dấu ;
const tach = (s) => String(s || '').split(';').map((t) => t.trim()).filter(Boolean)

// Threads riêng của Thiện (28/12): Muse nạp bài để Thiện tự đăng và bài người khác kèm câu trả lời soạn sẵn.
// Bảng threads_rieng (SQL 030), RLS chỉ Thiện đọc được, nhân viên không thấy.
// Link chính thức của Threads (web intents): mở ô trả lời đúng bài, chữ điền sẵn. Thiện đọc lại rồi tự bấm Đăng.
// Threads làm hỏng emoji truyền qua link (ra ký tự lỗi, thử 30/12) nên bỏ emoji khỏi chữ điền sẵn.
const boEmoji = (s) => String(s || '').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200D\uFE0F\u20E3]/gu, '').replace(/ {2,}/g, ' ').replace(/ +$/gm, '')
export const linkRep = (link, chu) => {
  const ma = /^https:\/\/(?:www\.)?threads\.(?:com|net)\/(?:@[^/?#]+\/post|t)\/([\w-]+)/i.exec(link || '')?.[1]
  return ma ? `https://www.threads.com/intent/post?reply_post_shortcode=${ma}&text=${encodeURIComponent(boEmoji(chu))}` : null
}
const MOI_LUOT = 20 // mỗi lần bấm mở tối đa 20 tab cho máy khỏi đơ
const MUC = { rep: 'Cần rep', bai: 'Bài tao đăng' }

export default function ThreadsCuaTao() {
  const notify = useToast()
  const [loai, setLoai] = useState('rep')
  const [ds, setDs] = useState(undefined) // undefined: đang tải, false: chưa có bảng
  const [dem, setDem] = useState({})
  const [daMo, setDaMo] = useState(() => new Set()) // bài đã mở trong lần xem trang này
  const [dangGhi, setDangGhi] = useState(false)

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
  const moDuoc = loai === 'rep' ? list.filter((x) => linkRep(x.link, x.chu)) : []
  const conMo = moDuoc.filter((x) => !daMo.has(x.id))
  const moHet = () => {
    const lo = (conMo.length ? conMo : moDuoc).slice(0, MOI_LUOT)
    const ok = []
    for (const x of lo) {
      const w = window.open(linkRep(x.link, x.chu), '_blank') // không dùng noopener ở đây vì sẽ không biết tab có bị chặn
      if (!w) break
      w.opener = null
      ok.push(x.id)
    }
    setDaMo((s) => new Set([...(conMo.length ? s : []), ...ok]))
    if (ok.length < lo.length) notify(`Chrome chặn, mới mở được ${ok.length}/${lo.length} bài. Bấm biểu tượng cửa sổ bị chặn trên thanh địa chỉ, chọn Luôn cho phép, rồi bấm lại`, true)
    else notify(`Đã mở ${ok.length} bài`)
  }
  const repHet = async () => {
    const ids = list.map((x) => x.id)
    if (!confirm(`Đánh dấu đã rep cả ${ids.length} bài đang hiện?\nBài nào chưa rep thì bấm Bỏ hoặc xử lý trước.`)) return
    setDangGhi(true)
    const { error } = await sb.from('threads_rieng').update({ trang_thai: 'xong', xong_luc: new Date().toISOString() }).in('id', ids).eq('trang_thai', 'moi')
    setDangGhi(false)
    if (error) return notify(error.message, true)
    notify(`Đã đánh dấu rep ${ids.length} bài`)
    tai()
  }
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
      {loai === 'rep' && list.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 6 }}>
          {moDuoc.length > 0 && <button className="btn sm" onClick={moHet}>{!conMo.length ? 'Mở lại' : conMo.length < moDuoc.length ? 'Mở tiếp' : conMo.length > MOI_LUOT ? 'Mở trước' : 'Mở toàn bộ'} {Math.min(MOI_LUOT, conMo.length || moDuoc.length)} bài ↗</button>}
          <button className="btn ghost sm" disabled={dangGhi} onClick={repHet}>{dangGhi ? 'Đang lưu...' : `Đã rep toàn bộ ${list.length} bài`}</button>
          <span className="mini">Câu rep điền sẵn (trừ emoji), mày đọc lại rồi bấm Đăng.</span>
        </div>
      )}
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
