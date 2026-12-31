import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../lib/api.js'
import { vnToday, addDays, longDate, timeVN } from '../lib/date.js'
import { useToast } from '../App.jsx'
import { AnhBam, useAnhUrls, useTaiAnh } from './AnhKho.jsx'
import { linkRep } from './ThreadsCuaTao.jsx'
import { KPI_THREADS, NGUOI_THREADS, TAY_EPIX_TU, threadsLink } from './KhoBai.jsx'

// Threads EPIX của An, Châu (31/12, Thiện yêu cầu): cùng kiểu với mục Thienbk, bài và câu rep chia mỗi người 50%.
// Nạp bằng scripts/bot.mjs threads-doi. Câu rep nằm chung bảng threads_kho_bai với loai = 'rep', nguon = bài của họ.
//   Đăng bài / Bỏ : threads_kho_dang (Bỏ = dòng không có link). Đã rep: threads_seed_done. Bài tự viết: threads_kt_dang.
const HIEN = 10 // luôn hiện 10 bài để chọn, bấm Bỏ hoặc Đã đăng thì bài dự trữ lên thay
const NGAY_REP = 3 // câu rep quá 3 ngày thì ẩn, bài của họ đã nguội
const MO_LUOT = 10
const LINK_SAI = 'Link chưa đúng. Trên Threads bấm dấu ba chấm của bài, chọn Sao chép liên kết rồi dán lại'
const vnDate = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(ts))
const goi = (ten) => (ten || '').trim().split(' ').pop()
const maBai = (link) => (link || '').match(/\/(?:post|share)\/([A-Za-z0-9_-]+)$/)?.[1]
const COT = 'ma,stt,loai,chu,binh_luan_dau,anh,nguon,tac_gia_goc,binh_luan_cheo,tao_luc'

export default function ThreadsDoi({ me }) {
  const notify = useToast()
  const today = vnToday()
  const [muc, setMuc] = useState('bai')
  const [date, setDate] = useState(today)
  const [ds, setDs] = useState(undefined)
  const [nguoiXem, setNguoiXem] = useState(null)
  const [linkCua, setLinkCua] = useState({}) // mã bài -> link đang dán; có khoá = ô dán link đang mở
  const [linkTay, setLinkTay] = useState('')
  const [busy, setBusy] = useState(null)
  const [daMo, setDaMo] = useState(() => new Set())

  const tai = useCallback(async () => {
    const tuRep = new Date(Date.now() - NGAY_REP * 864e5).toISOString()
    const dau = addDays(date, -1) + 'T17:00:00Z', cuoi = date + 'T17:00:00Z'
    const [m, cho, dang, tay, rep] = await Promise.all([
      sb.from('members').select('id,name'),
      sb.from('threads_kho_bai').select(COT + ',threads_kho_dang(ma)').eq('kenh', 'epix').is('threads_kho_dang', null).order('stt').limit(1000),
      sb.from('threads_kho_dang').select(`ma,member_id,luc,link,threads_kho_bai!inner(${COT},kenh)`).eq('threads_kho_bai.kenh', 'epix').gte('luc', dau).lt('luc', cuoi).order('luc'),
      sb.from('threads_kt_dang').select('id,member_id,luc,link').gte('luc', dau > TAY_EPIX_TU ? dau : TAY_EPIX_TU).lt('luc', cuoi).order('luc'),
      sb.from('threads_seed_done').select('link,member_id,done_at').gte('done_at', tuRep < dau ? tuRep : dau).limit(1000),
    ])
    const loi = [m, cho, dang, tay, rep].find((r) => r.error)
    if (loi) { notify(loi.error.message, true); return setDs((d) => d || null) }
    const daRep = new Set(rep.data.map((x) => x.link))
    setDs({
      ten: Object.fromEntries(m.data.map((x) => [x.id, x.name])),
      bai: cho.data.filter((x) => x.loai !== 'rep'),
      rep: cho.data.filter((x) => x.loai === 'rep' && x.tao_luc >= tuRep && !daRep.has(x.nguon)).sort((a, b) => b.tao_luc.localeCompare(a.tao_luc)),
      dang: dang.data.map((x) => ({ ...x, bai: x.threads_kho_bai })),
      tay: tay.data,
      repXong: rep.data.filter((x) => vnDate(x.done_at) === date),
    })
  }, [notify, date])
  useEffect(() => { tai() }, [tai])

  const nguoi = useMemo(() => Object.keys(ds?.ten || {}).filter((id) => NGUOI_THREADS.epix.test(ds.ten[id].trim())).sort((a, b) => ds.ten[a].localeCompare(ds.ten[b])), [ds])
  const laNguoiDang = nguoi.includes(me.id)
  const ai = laNguoiDang ? me.id : nguoi.includes(nguoiXem) ? nguoiXem : nguoi[0]
  const cua = (x) => nguoi[(x.stt ?? 0) % nguoi.length] === ai
  const bai = (ds?.bai || []).filter(cua)
  const rep = (ds?.rep || []).filter(cua)
  const hien = bai.slice(0, HIEN)
  const daDang = [...(ds?.dang || []), ...(ds?.tay || [])].filter((x) => x.member_id === ai && threadsLink(x.link)).sort((a, b) => a.luc.localeCompare(b.luc))
  const daBo = (ds?.dang || []).filter((x) => !x.link && (x.member_id === ai || cua(x.bai)))
  const soRep = (ds?.repXong || []).filter((x) => x.member_id === ai).length
  const duocSua = laNguoiDang || me.role === 'admin'

  const urls = useAnhUrls([...hien.map((x) => x.anh), ...daDang.map((x) => x.bai?.anh)])
  const taiAnh = useTaiAnh()
  const chep = (t) => navigator.clipboard.writeText(t).then(() => notify('Đã chép'), () => notify('Không chép được', true))
  const loiChu = (e) => /duplicate|unique/i.test(e.message) ? 'Bài hoặc link này đã được ghi rồi' : /check constraint/i.test(e.message) ? LINK_SAI : e.message
  const ghi = async (khoa, viec, xong) => {
    setBusy(khoa)
    const { error } = await viec
    setBusy(null)
    if (error) { notify(loiChu(error), true); return false }
    notify(xong); tai(); return true
  }
  const trung = (link) => daDang.some((x) => maBai(x.link) === maBai(link))
  const dongO = (ma) => setLinkCua((l) => { const c = { ...l }; delete c[ma]; return c })
  const dangXong = async (x) => {
    const link = threadsLink(linkCua[x.ma])
    if (!link) return notify(LINK_SAI, true)
    if (trung(link)) return notify('Link này đã ghi rồi', true)
    if (await ghi(x.ma, sb.from('threads_kho_dang').insert({ ma: x.ma, member_id: ai, link }), 'Đã ghi bài đăng')) { dongO(x.ma); setDate(today) }
  }
  const bo = (x) => ghi(x.ma, sb.from('threads_kho_dang').insert({ ma: x.ma, member_id: ai }), x.loai === 'rep' ? 'Đã bỏ câu rep' : 'Đã bỏ, bài khác lên thay')
  const layLai = (x) => ghi(x.ma, sb.from('threads_kho_dang').delete().eq('ma', x.ma), 'Bài đã về lại danh sách')
  const repXong = (x) => ghi(x.ma, sb.from('threads_seed_done').insert({ ngay: today, link: x.nguon, member_id: ai }), 'Đã ghi rep')
  const xoaTay = (x) => ghi(x.id, sb.from('threads_kt_dang').delete().eq('id', x.id), 'Đã xoá link')
  const ghiTay = async (e) => {
    e.preventDefault()
    const link = threadsLink(linkTay)
    if (!link) return notify(LINK_SAI, true)
    if (trung(link)) return notify('Link này đã ghi rồi', true)
    if (await ghi('tay', sb.from('threads_kt_dang').insert({ member_id: ai, link }), 'Đã ghi link bài tự viết')) { setLinkTay(''); setDate(today) }
  }
  const conMo = rep.filter((x) => !daMo.has(x.ma) && linkRep(x.nguon, x.chu))
  const moHet = () => {
    const lo = conMo.slice(0, MO_LUOT), ok = []
    for (const x of lo) {
      const w = window.open(linkRep(x.nguon, x.chu), '_blank')
      if (!w) break
      w.opener = null; ok.push(x.ma)
    }
    setDaMo((s) => new Set([...s, ...ok]))
    if (ok.length < lo.length) notify(`Chrome chặn, mới mở được ${ok.length}/${lo.length} bài. Bấm biểu tượng cửa sổ bị chặn trên thanh địa chỉ, chọn Luôn cho phép, rồi bấm lại`, true)
  }

  if (ds === undefined) return <section className="card"><p className="empty">Đang tải...</p></section>
  if (!ds || !nguoi.length) return <section className="card"><p className="empty">Không tải được bài Threads. Tải lại trang giúp mình.</p></section>

  const MUC = { rep: ['Cần rep', rep.length], bai: ['Bài đăng', hien.length], xong: ['Đã đăng', daDang.length] }
  const kpi = KPI_THREADS.epix
  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 12 }}>
        {!laNguoiDang && (
          <div className="seg inline">
            {nguoi.map((id) => <button key={id} className={ai === id ? 'on' : ''} onClick={() => setNguoiXem(id)}>{goi(ds.ten[id])}</button>)}
          </div>
        )}
        <span><b>{date === today ? 'Hôm nay' : longDate(date)}:</b> đăng {daDang.length}/{kpi} bài, rep {soRep} câu</span>
        {daDang.length >= kpi && <span className="chip ok">Đủ bài</span>}
      </div>
      <div className="seg" style={{ marginBottom: 10 }}>
        {Object.entries(MUC).map(([k, [ten, n]]) => (
          <button key={k} className={muc === k ? 'on' : ''} onClick={() => setMuc(k)}>{ten} <span className="count">{n}</span></button>
        ))}
      </div>

      {muc === 'rep' && <>
        {rep.length === 0 && <p className="empty">Chưa có câu rep nào. Bài mới quét xong sẽ hiện ở đây.</p>}
        {conMo.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 6 }}>
            <button className="btn sm" onClick={moHet}>Mở {Math.min(MO_LUOT, conMo.length)} bài ↗</button>
            <span className="mini">Câu rep điền sẵn (trừ emoji), đọc lại rồi mới bấm Đăng.</span>
          </div>
        )}
        <div className="th-list">
          {rep.map((x) => (
            <div key={x.ma} className="th-item">
              <div className="th-top">
                {x.tac_gia_goc && <span className="chip">@{x.tac_gia_goc}</span>}
                <span className="mini">{x.binh_luan_cheo?.[0]?.dang_luc}</span>
                <span className="th-nut">
                  <button className="btn ghost sm" onClick={() => chep(x.chu)}>Chép</button>
                  <a href={x.nguon} target="_blank" rel="noreferrer">Mở bài ↗</a>
                  {duocSua && <button className="btn sm" disabled={busy === x.ma} onClick={() => repXong(x)}>Đã rep</button>}
                  {duocSua && <button className="btn ghost sm" disabled={busy === x.ma} onClick={() => bo(x)}>Bỏ</button>}
                </span>
              </div>
              {x.binh_luan_cheo?.[0]?.trich && <div className="mini" style={{ margin: '4px 0' }}>Bài họ: {x.binh_luan_cheo[0].trich}</div>}
              <div className="th-text open">{x.chu}</div>
            </div>
          ))}
        </div>
      </>}

      {muc === 'bai' && <>
        <div className="mini" style={{ marginBottom: 6 }}>Chọn {kpi} bài để đăng hôm nay. Bài nào không hợp thì bấm Bỏ, bài khác lên thay ngay. Dự trữ còn {Math.max(0, bai.length - HIEN)} bài.</div>
        {bai.length < HIEN && <p className="kho-low"><span className="chip warn">Sắp hết bài</span> Chỉ còn {bai.length} bài, dưới {HIEN}.</p>}
        <div className="th-list">
          {hien.map((x) => (
            <div key={x.ma} className="th-item">
              <div className="th-top">
                <span className="th-nut">
                  <button className="btn ghost sm" onClick={() => chep(x.chu)}>Chép</button>
                  {x.anh && <button className="btn ghost sm" onClick={() => taiAnh(x.anh)}>Tải ảnh</button>}
                  {x.nguon && <a href={x.nguon} target="_blank" rel="noreferrer">Bài gốc ↗</a>}
                  {duocSua && <button className="btn sm" onClick={() => setLinkCua((l) => ({ ...l, [x.ma]: l[x.ma] ?? '' }))}>Đã đăng</button>}
                  {duocSua && <button className="btn ghost sm" disabled={busy === x.ma} onClick={() => bo(x)}>Bỏ</button>}
                </span>
              </div>
              <div className="th-text open">{x.chu}</div>
              {urls[x.anh] && <div className="th-anh"><AnhBam name={x.anh} url={urls[x.anh]} onTai={taiAnh} /></div>}
              {x.binh_luan_dau && <div className="th-reply"><b>Bình luận đầu:</b> {x.binh_luan_dau} <button className="btn ghost sm" onClick={() => chep(x.binh_luan_dau)}>Chép</button></div>}
              {x.ma in linkCua && (
                <form className="kho-done" onSubmit={(e) => { e.preventDefault(); dangXong(x) }}>
                  <input className="input" autoFocus aria-label="Link bài Threads vừa đăng" placeholder="Dán link bài Threads vừa đăng" value={linkCua[x.ma]} onChange={(e) => setLinkCua((l) => ({ ...l, [x.ma]: e.target.value }))} />
                  <button className="btn sm" disabled={busy === x.ma || !linkCua[x.ma].trim()}>Ghi</button>
                  <button type="button" className="btn ghost sm" onClick={() => dongO(x.ma)}>Đóng</button>
                </form>
              )}
            </div>
          ))}
        </div>
      </>}

      {muc === 'xong' && <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 6 }}>
          <div className="seg inline">
            <button onClick={() => setDate(addDays(date, -1))}>‹ Hôm trước</button>
            <button className={date === today ? 'on' : ''} onClick={() => setDate(today)}>Hôm nay</button>
            <button disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>Hôm sau ›</button>
          </div>
        </div>
        {duocSua && (
          <form className="kho-done" onSubmit={ghiTay}>
            <input className="input" aria-label="Link bài tự viết" placeholder="Bài tự viết, không lấy từ kho: dán link vào đây" value={linkTay} onChange={(e) => setLinkTay(e.target.value)} />
            <button className="btn sm" disabled={busy === 'tay' || !linkTay.trim()}>Ghi link</button>
          </form>
        )}
        {daDang.length === 0 && <p className="empty">Chưa có bài nào được ghi trong ngày này.</p>}
        <div className="th-list">
          {daDang.map((x) => (
            <div key={x.ma || x.id} className="th-item">
              <div className="th-top">
                <b>{timeVN(x.luc)}</b>{!x.ma && <span className="chip">Bài tự viết</span>}
                <span className="th-nut">
                  <a href={x.link} target="_blank" rel="noreferrer">Mở bài ↗</a>
                  {duocSua && <button className="btn ghost sm" disabled={busy === (x.ma || x.id)} onClick={() => (x.ma ? layLai(x) : xoaTay(x))}>{x.ma ? 'Bỏ tích' : 'Xoá'}</button>}
                </span>
              </div>
              {x.bai && <div className="th-text">{x.bai.chu}</div>}
              {/* Đăng xong thường một lúc sau mới bình luận nên giữ câu bình luận ở đây */}
              {x.bai?.binh_luan_dau && <div className="th-reply"><b>Bình luận đầu:</b> {x.bai.binh_luan_dau} <button className="btn ghost sm" onClick={() => chep(x.bai.binh_luan_dau)}>Chép</button></div>}
            </div>
          ))}
        </div>
        {daBo.length > 0 && (
          <details className="kho-hd" style={{ marginTop: 12 }}>
            <summary>Đã bỏ {date === today ? 'hôm nay' : 'ngày này'}: {daBo.length}</summary>
            {daBo.map((x) => (
              <div key={x.ma} className="kho-done">
                <span className="mini" style={{ flex: 1 }}>{x.bai.loai === 'rep' ? 'Câu rep: ' : ''}{x.bai.chu.slice(0, 90)}</span>
                {duocSua && <button className="btn ghost sm" disabled={busy === x.ma} onClick={() => layLai(x)}>Lấy lại</button>}
              </div>
            ))}
          </details>
        )}
      </>}

      <details className="kho-hd" style={{ marginTop: 14 }}>
        <summary><b>Hướng dẫn</b></summary>
        <ol>
          <li>Mỗi ngày đăng {kpi} bài bằng nick Threads của mình, rải từ sáng tới tối, mỗi bài cách nhau khoảng 45-60 phút.</li>
          <li>Chép chữ, tải ảnh rồi đăng. Đăng xong thì tự bình luận câu "Bình luận đầu" ngay dưới bài.</li>
          <li>Bấm Đã đăng rồi dán link bài. Có link thì bài mới được tính.</li>
          <li>Mục Cần rep: mở bài, đọc lại câu soạn sẵn cho hợp rồi mới đăng. Rep xong bấm Đã rep.</li>
          <li>Được sửa chữ cho hợp giọng của mình. Đừng kể chuyện chưa có thật như điểm thi hay đã đậu.</li>
          <li>Ai hỏi về EPIX mà không chắc thì hỏi Thiện, đừng đoán.</li>
          <li>Threads cảnh báo hoặc hạn chế nick thì dừng và báo Thiện.</li>
        </ol>
      </details>
    </section>
  )
}
