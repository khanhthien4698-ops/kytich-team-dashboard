import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sb } from '../lib/api.js'
import { vnToday, addDays, longDate, timeVN } from '../lib/date.js'
import { useToast } from '../App.jsx'
import { AnhBam, useAnhUrls, useTaiAnh } from './AnhKho.jsx'

// Kho bài Threads EPIX (Thiện yêu cầu 25/11 qua phiên 21): người đăng chép bài, tải ảnh, đăng tay rồi bấm "Đã đăng".
// Nội dung: bảng threads_kho_bai (bot nạp bằng scripts/bot.mjs threads-kho). Đã đăng: bảng threads_kho_dang.
// Ảnh: bucket riêng tư threads-kho, xem qua link ký tạm 1 giờ.

const LOW = 30
const PAGE = 10
const SHOW_MAX = 50 // bảng luôn đầy tối đa 50 bài, đăng hoặc bỏ qua thì bài trong kho dự trữ tự lên thay (Thiện 25/11)
// Ảnh bình luận: bài Muse nạp (SQL 028) ghi tên ở cột anh_bl; bài bot nạp cũ lưu cố định <mã>-bl.jpg
const anhBl = (x) => x.anh_bl || (x.binh_luan_dau && !x.nguon && /^(M|KT)-/.test(x.ma) ? x.ma + '-bl.jpg' : null)
const LOAI = { meo: 'Mẹo', 'do-cau': 'Đố câu', 'tu-vung': 'Từ vựng', hoi: 'Hỏi', web: 'Giới thiệu web', 'hoi-dap': 'Hỏi', 'nhat-ky': 'Nhật ký', 'luyen-part': 'Luyện Part', 'chuan-dau-ra': 'Chuẩn đầu ra' }
const vnDate = (ts) => !ts ? vnToday() : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(ts))
// Link bài Threads bắt buộc (Thiện chốt 25/11): threads.com hoặc threads.net, dạng /@nick/post/MÃ.
// Bỏ phần sau dấu ? và #, đưa về một dạng chuẩn để so trùng (cùng MÃ = cùng bài).
// 31/12 (Thiện chốt): An, Châu, Quyên đăng EPIX, mỗi người 5 bài/ngày (giao diện ở ThreadsDoi.jsx). Kho Kỳ Tích tạm dừng: không ai được giao, không có chỉ tiêu.
// Đổi người hoặc chỉ tiêu thì sửa 2 hằng này VÀ 2 hằng cùng tên trong supabase/functions/lich-zalo/index.ts.
export const KPI_THREADS = { epix: 5, kytich: 0 }
export const NGUOI_THREADS = { epix: /(^|\s)(an|châu|quyên)$/i, kytich: /(?!)/ } // /(?!)/ = không khớp ai
// Chia bài và câu rep EPIX theo stt, thứ tự cố định An, Châu, Quyên. Bài nạp trước khi thêm Quyên (stt dưới mốc) vẫn của An, Châu như cũ.
// Đổi thì sửa cả lệnh threads-doi trong scripts/bot.mjs.
export const MOC_CHIA_3 = 281
const THU_TU = ['an', 'châu', 'quyên']
export const xepNguoi = (ids, ten) => { const k = (id) => THU_TU.indexOf(ten[id].trim().split(' ').pop().toLowerCase()); return [...ids].sort((a, b) => k(a) - k(b)) }
export const chuCua = (stt, nguoi) => nguoi[(stt ?? 0) % ((stt ?? 0) < MOC_CHIA_3 ? 2 : nguoi.length)]
// 25/12 (Thiện yêu cầu): bài tự viết, không lấy từ kho, chỉ dán link. Lưu ở bảng threads_kt_dang (SQL 026, trước đây của kênh Kỳ Tích).
// Từ mốc này mọi dòng trong bảng đó tính là EPIX; dòng cũ hơn vẫn là Kỳ Tích. Giữ giống TAY_EPIX_TU trong lich-zalo/index.ts.
export const TAY_EPIX_TU = '2026-12-24T17:00:00Z' // 0h ngày 25/12 giờ Việt Nam
export function threadsLink(raw) {
  // Nhận cả khi dán kèm chữ khác, link có đuôi ?xmt=..., /media, chữ hoa ở tên miền
  const t = String(raw || '').trim()
  const m = t.match(/threads\.(?:com|net)\/@([A-Za-z0-9._]{1,40})\/post\/([A-Za-z0-9_-]{5,40})(?![A-Za-z0-9_-])/i)
  if (m) return `https://www.threads.com/@${m[1]}/post/${m[2]}`
  // Threads bản máy tính "Sao chép liên kết" ra dạng /share/MÃ (thêm 25/11, SQL 018)
  const s = t.match(/threads\.(?:com|net)\/share\/([A-Za-z0-9_-]{5,40})(?![A-Za-z0-9_-])/i)
  return s ? `https://www.threads.com/share/${s[1]}` : null
}
const codeOf = (link) => { const m = (link || '').match(/\/(post|share)\/([A-Za-z0-9_-]+)$/); return m ? m[1] + ':' + m[2] : null }
const LINK_SAI = 'Link chưa đúng. Trên Threads bấm dấu ba chấm của bài, chọn Sao chép liên kết rồi dán lại'

// 02/12 (SQL 027): 2 kênh dùng chung bảng kho. Ai đăng kênh nào, bao nhiêu bài: NGUOI_THREADS và KPI_THREADS ở trên.
const KENH = {
  epix: { ten: 'Kho bài EPIX', kpi: KPI_THREADS.epix, rieng: true },
  kytich: { ten: 'Kho bài Kỳ Tích', kpi: KPI_THREADS.kytich },
}
export default function KhoBai({ me, kenh = 'epix' }) {
  const K = KENH[kenh] || KENH.epix
  const notify = useToast()
  const today = vnToday()
  const [date, setDate] = useState(today)
  const [bai, setBai] = useState(undefined)
  const [dang, setDang] = useState([])
  const [tay, setTay] = useState([]) // bài tự viết, chỉ có link (kênh EPIX)
  const [linkTay, setLinkTay] = useState('')
  const [names, setNames] = useState({})
  const [links, setLinks] = useState({})
  const [show, setShow] = useState(PAGE)
  const [busy, setBusy] = useState(null)

  const khoRef = useRef(null) // bài trong kho đã tải: bấm Đã đăng / Bỏ qua thì chỉ tải lại danh sách đã đăng (26/12, đỡ băng thông)
  const load = useCallback(async (lai = true) => {
    const [b, d, m, t] = await Promise.all([
      !lai && khoRef.current ? { data: khoRef.current } : sb.from('threads_kho_bai').select('ma,ngay_goi_y,stt,loai,chu,binh_luan_dau,anh,anh2,anh_bl,nguon,binh_luan_cheo').eq('kenh', kenh).order('ma').limit(2000),
      sb.from('threads_kho_dang').select('ma,member_id,luc,link').limit(5000),
      sb.from('members').select('id,name'),
      kenh === 'epix' ? sb.from('threads_kt_dang').select('id,member_id,luc,link').gte('luc', TAY_EPIX_TU).order('luc').limit(5000) : { data: [] },
    ])
    if (t.error) notify(t.error.message, true)
    setTay((t.data || []).map((x) => ({ ...x, tay: true })))
    if (b.error) {
      if (/threads_kho_bai|schema cache|does not exist/i.test(b.error.message)) return setBai(false)
      notify(b.error.message, true); return setBai(null)
    }
    khoRef.current = b.data || []
    setBai(b.data || [])
    const mine = new Set((b.data || []).map((x) => x.ma))
    setDang((d.data || []).filter((x) => mine.has(x.ma)))
    setNames(Object.fromEntries((m.data || []).map((x) => [x.id, x.name])))
  }, [notify, kenh])
  useEffect(() => { khoRef.current = null; load() }, [load])

  const byMa = useMemo(() => Object.fromEntries(dang.map((x) => [x.ma, x])), [dang])
  // 08/12: chia hẳn bài theo stt cho từng người trong kênh, khỏi đăng trùng nhau (1 người thì nhận hết).
  const nguoi = useMemo(() => Object.keys(names).filter((id) => NGUOI_THREADS[kenh]?.test((names[id] || '').trim())).sort((a, b) => names[a].localeCompare(names[b])), [names, kenh])
  const chuBai = (x) => !K.rieng || !nguoi.length ? null : nguoi[(x.stt ?? 0) % nguoi.length]
  const xemRieng = K.rieng && me.role !== 'admin' && nguoi.includes(me.id)
  const queue = useMemo(() => (bai || []).filter((x) => !byMa[x.ma] && (!xemRieng || chuBai(x) === me.id)), [bai, byMa, xemRieng, nguoi, me.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Dòng không có link = bài đã bấm "Bỏ qua" (từ 25/11 "Đã đăng" luôn bắt buộc link)
  const posted = useMemo(() => [...dang, ...tay].filter((x) => x.link && vnDate(x.luc) === date).sort((a, b) => a.luc.localeCompare(b.luc)), [dang, tay, date])
  const skipped = useMemo(() => dang.filter((x) => !x.link && vnDate(x.luc) === date).sort((a, b) => b.luc.localeCompare(a.luc)), [dang, date])
  const baiOf = useMemo(() => Object.fromEntries((bai || []).map((x) => [x.ma, x])), [bai])
  const board = queue.slice(0, SHOW_MAX)
  const shown = board.slice(0, show)

  // Link ký tạm cho ảnh đang hiện (hàng chờ + đã đăng ngày đang xem), gồm cả ảnh 2 và ảnh bình luận
  const urls = useAnhUrls([...shown, ...posted.map((p) => baiOf[p.ma]).filter(Boolean)].flatMap((x) => [x.anh, x.anh2, anhBl(x)]))
  const copy = (text, what) => navigator.clipboard.writeText(text).then(() => notify('Đã chép ' + what), () => notify('Không chép được', true))
  const taiAnh = useTaiAnh()
  const download = (x) => taiAnh(x.anh)
  // Cùng 1 bài Threads không được ghi cho 2 bài trong kho
  const dupOf = (link, ma) => [...dang, ...tay].find((p) => (p.tay || p.ma !== ma) && codeOf(p.link) && codeOf(p.link) === codeOf(link))
  const dupTen = (d) => d.tay ? 'Link này đã ghi rồi' : `Link này đã ghi cho bài ${d.ma}`
  const dupMsg = (error) => /ma_bai_threads|ma_share_threads/i.test(error.message) ? 'Link này đã ghi cho bài khác trong kho' : /duplicate|unique/i.test(error.message) ? 'Bài này đã có người bấm đăng rồi' : /link_dang|check constraint/i.test(error.message) ? LINK_SAI : error.message
  const markDone = async (x) => {
    const link = threadsLink(links[x.ma])
    if (!link) return notify(LINK_SAI, true)
    const d = dupOf(link, x.ma)
    if (d) return notify(dupTen(d), true)
    setBusy(x.ma)
    const { error } = await sb.from('threads_kho_dang').insert({ ma: x.ma, member_id: me.id, link })
    setBusy(null)
    if (error) return notify(dupMsg(error), true)
    setLinks((l) => { const c = { ...l }; delete c[x.ma]; return c })
    if (date !== today) setDate(today)
    notify('Đã ghi đăng bài ' + x.ma); load(false)
  }
  const ghiTay = async (e) => {
    e.preventDefault()
    const link = threadsLink(linkTay)
    if (!link) return notify(LINK_SAI, true)
    const d = dupOf(link)
    if (d) return notify(dupTen(d), true)
    setBusy('tay')
    const { error } = await sb.from('threads_kt_dang').insert({ member_id: me.id, link })
    setBusy(null)
    if (error) return notify(/duplicate|unique/i.test(error.message) ? 'Link này đã ghi rồi' : /check constraint/i.test(error.message) ? LINK_SAI : error.message, true)
    setLinkTay('')
    if (date !== today) setDate(today)
    notify('Đã ghi link bài Threads'); load(false)
  }
  const xoaTay = async (p) => {
    setBusy(p.id)
    const { error } = await sb.from('threads_kt_dang').delete().eq('id', p.id)
    setBusy(null)
    if (error) return notify(error.message, true)
    notify('Đã xoá link'); load(false)
  }
  const skip = async (x) => {
    setBusy(x.ma)
    const { error } = await sb.from('threads_kho_dang').insert({ ma: x.ma, member_id: me.id })
    setBusy(null)
    if (error) return notify(dupMsg(error), true)
    if (date !== today) setDate(today)
    notify('Đã bỏ bài ' + x.ma + ' khỏi bảng'); load(false)
  }
  const undo = async (p) => {
    setBusy(p.ma)
    const { error } = await sb.from('threads_kho_dang').delete().eq('ma', p.ma)
    setBusy(null)
    if (error) return notify(error.message, true)
    notify('Bài đã về lại hàng chờ'); load(false)
  }
  const saveLink = async (p) => {
    const link = threadsLink(links[p.ma] ?? p.link)
    if (!link) return notify(LINK_SAI, true)
    const d = dupOf(link, p.ma)
    if (d) return notify(dupTen(d), true)
    const { error } = await sb.from('threads_kho_dang').update({ link }).eq('ma', p.ma)
    if (error) return notify(dupMsg(error), true)
    setLinks((l) => { const c = { ...l }; delete c[p.ma]; return c })
    notify('Đã lưu link'); load(false)
  }
  const canEdit = (p) => p.member_id === me.id || me.role === 'admin'

  const head = (
    <div className="card-h">
      <h2>{K.ten}</h2><span className="count">{bai ? `${Math.min(queue.length, SHOW_MAX)} bài trên bảng · kho còn ${Math.max(0, queue.length - SHOW_MAX)} bài dự trữ` : ''}</span>
    </div>
  )
  if (bai === undefined) return <section className="card">{head}<p className="empty">Đang tải...</p></section>
  if (bai === false) return <section className="card">{head}<p className="empty">Kho bài chưa có bảng dữ liệu. Chạy file supabase/015_threads_kho_bai.sql xong là dùng được.</p></section>
  if (bai === null) return <section className="card">{head}<p className="empty">Không tải được kho bài.</p></section>

  const counted = posted.filter((p) => threadsLink(p.link))
  // Kho chung nhiều người (Kỳ Tích): chỉ tiêu tính riêng từng người, nhân viên thấy số của mình
  const mineOnly = K.rieng && me.role !== 'admin'
  const n = mineOnly ? counted.filter((p) => p.member_id === me.id).length : counted.length
  // Số bài thiếu link tính đúng phạm vi đang xem (nhân viên Kỳ Tích chỉ bài của mình)
  const noLink = (mineOnly ? posted.filter((p) => p.member_id === me.id) : posted).filter((p) => !threadsLink(p.link)).length
  const per = Object.entries(counted.reduce((o, p) => ({ ...o, [p.member_id]: (o[p.member_id] || 0) + 1 }), {}))

  return (
    <>
      <section className="card">
        <div className="card-h">
          <h2>{date === today ? 'Hôm nay đã đăng' : 'Đã đăng ngày ' + longDate(date)}</h2>
          <div className="seg inline hint">
            <button onClick={() => setDate(addDays(date, -1))}>‹ Hôm trước</button>
            <button className={date === today ? 'on' : ''} onClick={() => setDate(today)}>Hôm nay</button>
            <button disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>Hôm sau ›</button>
          </div>
        </div>
        {K.kpi ? <>
        <div className="kho-kpi"><b>{n}</b>/{K.rieng && !mineOnly ? K.kpi * Math.max(1, nguoi.length) : K.kpi} bài{mineOnly ? ' của bạn' : ''}{n >= (K.rieng && !mineOnly ? K.kpi * Math.max(1, nguoi.length) : K.kpi) && <span className="chip ok">Đủ chỉ tiêu</span>}</div>
        <div className={'bar' + (n >= K.kpi ? ' full' : '')}><span style={{ width: Math.min(100, Math.round((n / (K.rieng && !mineOnly ? K.kpi * Math.max(1, nguoi.length) : K.kpi)) * 100)) + '%' }} /></div>
        </> : <div className="kho-kpi"><b>{n}</b> bài <span className="mini">(chưa có chỉ tiêu)</span></div>}
        {noLink > 0 && <div className="mini"><span className="chip warn">{noLink} bài chưa có link</span> chưa được tính, dán link ở mục bài đã đăng bên dưới.</div>}
        {per.length > 0 && <div className="mini">{per.map(([id, k]) => `${names[id] || '?'}: ${k}${K.rieng ? '/' + K.kpi : ''} bài`).join(' · ')}</div>}
        {kenh === 'epix' && (
          <form className="kho-done" style={{ marginTop: 14 }} onSubmit={ghiTay}>
            <input className="input" aria-label="Link bài Threads vừa đăng" placeholder="Dán link bài Threads vừa đăng" value={linkTay} onChange={(e) => setLinkTay(e.target.value)} />
            <button className="btn sm" disabled={busy === 'tay' || !linkTay.trim()}>Ghi link</button>
          </form>
        )}
        {kenh === 'epix' && <div className="mini" style={{ marginTop: 6 }}>Dùng ô này cho bài tự viết. Bài lấy từ kho thì dán link ở ngay dưới bài đó.</div>}
        {queue.length < LOW && <p className="kho-low"><span className="chip warn">Sắp hết bài</span> Hàng chờ còn {queue.length} bài, dưới {LOW}. Cần nạp thêm bài vào kho.</p>}
      </section>

      <section className="card">
        <details className="kho-hd" open={me.role !== 'admin'}>
          <summary><b>Hướng dẫn đăng</b> (đọc trước khi đăng)</summary>
          {kenh === 'kytich' ? <>
            <p><b>Kho này đang tạm dừng</b>. Từ 25/12 cả team đăng bài ở kho EPIX.</p>
            <ol>
              <li>Trước bài đầu tiên, thêm vào phần giới thiệu hồ sơ Threads: <b>Làm ở Aptis Kỳ Tích</b>.</li>
              <li>Mỗi bài: chép chữ, tải đúng ảnh đi kèm rồi đăng. Đăng xong, dán link bài vào ô bên dưới bài rồi bấm "Đã đăng". Phải có link thì bài mới được tính. Bấm xong, bài chuyển xuống mục "Bài đã đăng hôm nay", bình luận vẫn chép được ở đó.</li>
              <li>Đăng rải từ sáng tới tối, mỗi bài cách nhau khoảng 45-60 phút. Đừng đăng dồn.</li>
              <li>Bài có bình luận đầu: đăng xong thì tự bình luận câu đó ngay dưới bài của mình, kèm ảnh nếu có.</li>
              <li>Ai bình luận thì trả lời bằng lời của mình. Hỏi về Kỳ Tích mà không chắc thì hỏi Thiện, đừng đoán.</li>
              <li>Không dùng nick phụ, không nhờ nick khác vào thích hay bình luận bài của mình.</li>
              <li>Được sửa chữ cho hợp giọng của mình. Không thêm chuyện chưa xảy ra (điểm thi, đã thi, đã đậu...) và không nêu giá hay số lượng đề free.</li>
              <li>Thấy Threads cảnh báo, hạn chế nick hoặc lượt xem tụt hẳn thì dừng và báo Thiện.</li>
            </ol>
          </> : <>
            <p><b>Chỉ tiêu: An, Châu, Quyên mỗi người {K.kpi} bài mỗi ngày</b>, đăng bằng nick Threads của mình. Bài đã chia sẵn cho từng người nên không lo đăng trùng.</p>
            <ol>
              <li>Trước bài đầu tiên, sửa phần giới thiệu của hồ sơ thành <b>Làm ở EPIX TOEIC</b>, ô liên kết để <b>https://epixtoeic.vn</b>.</li>
              <li>Mỗi bài: chép chữ, tải đúng ảnh đi kèm rồi đăng. Đăng xong, dán link bài Threads vào ô bên dưới bài rồi bấm "Đã đăng". Phải có link thì bài mới được tính vào chỉ tiêu. Bấm xong, bài chuyển xuống mục "Bài đã đăng hôm nay", bình luận vẫn chép được ở đó.</li>
              <li>Bài tự viết, không lấy từ kho: đăng xong dán link vào ô ở đầu trang rồi bấm "Ghi link". Bài này cũng được tính vào chỉ tiêu.</li>
              <li>Đăng rải từ sáng tới tối, mỗi bài cách nhau khoảng 45-60 phút. Đừng đăng dồn.</li>
              <li>Bài có "Bình luận đầu": đăng bài xong thì tự bình luận câu đó ngay, kèm ảnh bình luận (nút "Tải ảnh bình luận").</li>
              <li>Bài nào thấy không ổn thì bấm "Bỏ qua", bài đó rời bảng và bài khác trong kho tự lên thay.</li>
              <li>Ai comment thì trả lời bằng lời của mình. Hỏi về EPIX mà không chắc thì hỏi Thiện, đừng đoán.</li>
              <li>Không dùng nick phụ hay nhờ nick ảo vào thích, comment bài của mình.</li>
              <li>Được sửa chữ cho hợp giọng của mình. Không thêm chuyện chưa xảy ra (điểm thi, đã đậu...).</li>
              <li>Thấy Threads cảnh báo, hạn chế nick hoặc lượt xem tụt hẳn thì dừng và báo Thiện.</li>
            </ol>
          </>}
        </details>
      </section>

      <section className="card">
        {head}
        {queue.length === 0 && <p className="empty">Hết bài chờ đăng. Bài mới nạp vào kho sẽ hiện ở đây.{kenh === 'epix' ? ' Bài tự viết thì dán link ở ô phía trên.' : ''}</p>}
        <div className="th-list">
          {shown.map((x) => (
            <div key={x.ma} className="th-item kho-item">
              {(urls[x.anh] || urls[x.anh2]) && <div className="kho-anh-cot"><AnhBam name={x.anh} url={urls[x.anh]} onTai={taiAnh} /><AnhBam name={x.anh2} url={urls[x.anh2]} onTai={taiAnh} /></div>}
              <div className="kho-body">
                <div className="th-top">
                  <b>{x.ma}</b>
                  {x.loai && <span className="chip">{LOAI[x.loai] || x.loai}</span>}
                  {K.rieng && !xemRieng && chuBai(x) && <span className="chip">{(names[chuBai(x)] || '').split(' ').pop()}</span>}
                  {x.ngay_goi_y && x.ngay_goi_y < today && <span className="chip warn">Tồn từ {x.ngay_goi_y.slice(8)}/{x.ngay_goi_y.slice(5, 7)}</span>}
                </div>
                <div className="th-text open kho-chu">{x.chu}</div>
                {x.binh_luan_dau && <div className="th-reply"><b>{x.loai === 'do-cau' ? 'Đáp án (bình luận sau 2-3 tiếng):' : 'Bình luận đầu (tự bình luận ngay sau khi đăng):'}</b> {x.binh_luan_dau}</div>}
                {urls[anhBl(x)] && <div className="th-anh"><AnhBam name={anhBl(x)} url={urls[anhBl(x)]} onTai={taiAnh} /></div>}
                {/* Bài Kỳ Tích kiểu mới (SQL 029): 4 bình luận chéo, mỗi cái kèm cặp xưng hô */}
                {Array.isArray(x.binh_luan_cheo) && x.binh_luan_cheo.length > 0 && (
                  <div className="th-reply kho-cheo">
                    <b>Bình luận chéo:</b>
                    {x.binh_luan_cheo.map((c, i) => (
                      <div key={i} className="kho-cheo-row">
                        <span>{i + 1}.{c.xung ? <i> ({c.xung})</i> : null} {c.chu}</span>
                        <button className="btn ghost sm" onClick={() => copy(c.chu, 'bình luận chéo ' + (i + 1))}>Chép</button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="kho-act">
                  <button className="btn ghost sm" onClick={() => copy(x.chu, 'bài')}>Chép bài</button>
                  {x.anh && <button className="btn ghost sm" onClick={() => download(x)}>Tải ảnh</button>}
                  {x.anh2 && <button className="btn ghost sm" onClick={() => download({ anh: x.anh2 })}>Tải ảnh 2</button>}
                  {x.binh_luan_dau && <button className="btn ghost sm" onClick={() => copy(x.binh_luan_dau, x.loai === 'do-cau' ? 'đáp án' : 'bình luận')}>{x.loai === 'do-cau' ? 'Chép đáp án' : 'Chép bình luận'}</button>}
                  {/* Ảnh bình luận: bài Muse nạp (SQL 028) ghi tên ở cột anh_bl; bài bot nạp cũ lưu cố định <mã>-bl.jpg */}
                  {x.binh_luan_dau && (x.anh_bl || (!x.nguon && /^(M|KT)-/.test(x.ma))) && <button className="btn ghost sm" onClick={() => download({ anh: x.anh_bl || x.ma + '-bl.jpg' })}>Tải ảnh bình luận</button>}
                  <button className="btn ghost sm" style={{ marginLeft: 'auto' }} disabled={busy === x.ma} onClick={() => skip(x)}>Bỏ qua</button>
                </div>
                <div className="kho-done">
                  <input className="input" placeholder="Dán link bài Threads vừa đăng (bắt buộc)" value={links[x.ma] || ''} onChange={(e) => setLinks((l) => ({ ...l, [x.ma]: e.target.value }))} />
                  <button className="btn sm" disabled={busy === x.ma} onClick={() => markDone(x)}>Đã đăng</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {board.length > show && <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setShow(show + PAGE)}>Xem thêm {Math.min(PAGE, board.length - show)} bài</button>}
        {skipped.length > 0 && (
          <details className="kho-hd" style={{ marginTop: 12 }}>
            <summary>Đã bỏ qua {date === today ? 'hôm nay' : 'ngày này'}: {skipped.length} bài</summary>
            {skipped.map((p) => (
              <div key={p.ma} className="kho-done">
                <span className="mini" style={{ flex: 1 }}>{p.ma} · {(baiOf[p.ma]?.chu || '').slice(0, 80)}</span>
                {canEdit(p) && <button className="btn ghost sm" disabled={busy === p.ma} onClick={() => undo(p)}>Lấy lại</button>}
              </div>
            ))}
          </details>
        )}
      </section>

      <section className="card">
        <div className="card-h"><h2>{date === today ? 'Bài đã đăng hôm nay' : 'Bài đã đăng ngày ' + longDate(date)}</h2><span className="count">{n}</span></div>
        {n === 0 && <p className="empty">Chưa có bài nào được ghi trong ngày này.</p>}
        <div className="th-list">
          {(xemRieng ? posted.filter((p) => p.member_id === me.id) : posted).map((p) => {
            if (p.tay) return (
              <div key={p.id} className="th-item kho-item">
                <div className="kho-body">
                  <div className="th-top">
                    <b>{timeVN(p.luc)}</b><span className="chip ok">Đã đăng</span><b>Bài tự viết</b>
                    <span className="mini">{names[p.member_id] || '?'}</span>
                    <a style={{ marginLeft: 'auto' }} href={p.link} target="_blank" rel="noreferrer">Mở bài ↗</a>
                    {canEdit(p) && <button className="btn ghost sm" disabled={busy === p.id} onClick={() => xoaTay(p)}>Xoá</button>}
                  </div>
                </div>
              </div>
            )
            const x = baiOf[p.ma] || { ma: p.ma, chu: '' }
            return (
              <div key={p.ma} className="th-item kho-item">
                <AnhBam name={x.anh} url={urls[x.anh]} onTai={taiAnh} nho />
                <div className="kho-body">
                  <div className="th-top">
                    <b>{timeVN(p.luc)}</b>{threadsLink(p.link) ? <span className="chip ok">Đã đăng</span> : <span className="chip warn">Chưa có link, chưa tính</span>}<b>{x.ma}</b>
                    <span className="mini">{names[p.member_id] || '?'}</span>
                    {p.link && <a style={{ marginLeft: 'auto' }} href={p.link} target="_blank" rel="noreferrer">Mở bài ↗</a>}
                  </div>
                  <div className="th-text">{x.chu}</div>
                  {/* 10/12: đăng xong thường một lúc sau mới bình luận, nên giữ bình luận + nút chép ở đây */}
                  {x.binh_luan_dau && <div className="th-reply"><b>{x.loai === 'do-cau' ? 'Đáp án:' : 'Bình luận đầu:'}</b> {x.binh_luan_dau}</div>}
                  {urls[anhBl(x)] && <div className="th-anh"><AnhBam name={anhBl(x)} url={urls[anhBl(x)]} onTai={taiAnh} nho /></div>}
                  {Array.isArray(x.binh_luan_cheo) && x.binh_luan_cheo.length > 0 && (
                    <div className="th-reply kho-cheo">
                      <b>Bình luận chéo:</b>
                      {x.binh_luan_cheo.map((c, i) => (
                        <div key={i} className="kho-cheo-row">
                          <span>{i + 1}.{c.xung ? <i> ({c.xung})</i> : null} {c.chu}</span>
                          <button className="btn ghost sm" onClick={() => copy(c.chu, 'bình luận chéo ' + (i + 1))}>Chép</button>
                        </div>
                      ))}
                    </div>
                  )}
                  {x.binh_luan_dau && (
                    <div className="kho-act">
                      <button className="btn ghost sm" onClick={() => copy(x.binh_luan_dau, x.loai === 'do-cau' ? 'đáp án' : 'bình luận')}>{x.loai === 'do-cau' ? 'Chép đáp án' : 'Chép bình luận'}</button>
                      {(x.anh_bl || (!x.nguon && /^(M|KT)-/.test(x.ma))) && <button className="btn ghost sm" onClick={() => download({ anh: x.anh_bl || x.ma + '-bl.jpg' })}>Tải ảnh bình luận</button>}
                    </div>
                  )}
                  {canEdit(p) && (
                    <div className="kho-done">
                      <input className="input" placeholder="Link bài trên Threads" value={links[p.ma] ?? p.link ?? ''} onChange={(e) => setLinks((l) => ({ ...l, [p.ma]: e.target.value }))} />
                      <button className="btn ghost sm" onClick={() => saveLink(p)}>Lưu link</button>
                      <button className="btn ghost sm" disabled={busy === p.ma} onClick={() => undo(p)}>Bỏ tích</button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
