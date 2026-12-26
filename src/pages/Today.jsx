import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as api from '../lib/api.js'
import { vnToday, addDays, longDate, timeVN, ddmm } from '../lib/date.js'
import { useToast } from '../App.jsx'
import Review from '../components/Review.jsx'
import { Mascot, Sheet, greet, store, shortName } from '../components/ui.jsx'
import { MySchedule } from '../components/Schedule.jsx'

export const KIND = { post: 'Bài đăng', comment: 'Trả lời bài người khác' }
export const KIND_SHORT = { post: 'Bài đăng', comment: 'Trả lời' }
const T_STATUS = { new: 'Mới', taken: 'Đã nhận', commented: 'Đã trả lời', skipped: 'Bỏ qua' }

// Đoán loại + group từ link Facebook
const groupKey = (u = '') => u.match(/groups\/([^/?#]+)/i)?.[1]?.toLowerCase()
export function detectLink(url, groups) {
  const kind = /[?&](reply_)?comment_id=|\/comment\//i.test(url) ? 'comment' : 'post'
  const k = groupKey(url)
  const group = k ? groups.find((g) => groupKey(g.url) === k) : null
  return { kind, group }
}

const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

// Chỉ đăng bài seeding ở 2 group này (Thiện chốt 06/11)
// 02/12 Thiện chốt: team chỉ seeding (đăng bài + trả lời bài) ở group Hội review đề; bỏ group Key Aptis miễn phí
export const POST_GROUPS = ['Hội review đề Aptis có tâm']
const GROUP_SHORT = { 'Key Aptis miễn phí - update liên tục': 'Key Aptis miễn phí', 'Hội review đề Aptis có tâm': 'Hội review đề (group mình)' }
const vnDate = (ts) => ts && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(ts))
// Bài cần trả lời: chỉ ở 2 group được seeding, cộng dồn từ 05/11 trở đi (bài cũ hơn ẩn khỏi danh sách) — Thiện chốt 06/11
export const TARGET_FROM = '2026-11-05'
export const targetToday = (x, today) => POST_GROUPS.includes(x.group_name) && x.date >= TARGET_FROM
  && (x.status !== 'commented' || vnDate(x.taken_at) === today)

export default function Today({ me, hasNav, viewId, onView }) {
  const notify = useToast()
  const isAdmin = me.role === 'admin'
  const [date, setDate] = useState(vnToday())
  const [members, setMembers] = useState([])
  const whoId = viewId || me.id
  const [d, setD] = useState(null)
  const [quick, setQuick] = useState(null) // { kind, ideaId, target }
  const [pickTab, setPickTab] = useState('comment')
  const [seenAt, setSeenAt] = useState('')
  const who = members.find((m) => m.id === whoId) || me
  // Xem việc của người khác: chỉ xem, không bấm được (trừ admin)
  const readOnly = who.id !== me.id && !isAdmin

  const load = useCallback(async () => {
    const t = vnToday()
    const y = addDays(t, -1)
    setDate(t)
    try {
      const [ms, rs, day, pool, gs, targets, yday, yrev, fb, hist, teamPosts, th] = await Promise.all([
        api.listMembers(), api.listRoutines(whoId), api.getDay(whoId, t), api.listIdeaPool(t), api.listGroups(),
        api.listActiveTargets(t, POST_GROUPS, TARGET_FROM), api.getDay(whoId, y), api.listReviewsSince(y), api.getFeedback(whoId, y),
        api.listPostsRange(addDays(t, -14), y), api.listPostsRange(addDays(t, -7), t), api.getThreadsSeeding(t),
      ])
      setMembers(ms)
      setD({
        routines: rs.filter((r) => r.active), day, pool, groups: gs.filter((g) => g.active), targets: targets.filter((x) => targetToday(x, t)), teamPosts, th,
        yday: { posts: yday.posts, reviewOf: Object.fromEntries(yrev.map((r) => [r.post_id, r])), fb },
        hist: hist.filter((p) => p.member_id === whoId),
      })
    } catch (x) { notify(x.message, true) }
  }, [whoId, notify])

  useEffect(() => { setD(null); load() }, [load])
  // Bot quét group khoảng 3 tiếng/lần: để tab mở thì cứ 5 phút tự tải lại
  useEffect(() => {
    const i = setInterval(() => document.visibilityState === 'visible' && load(), 5 * 60 * 1000)
    const f = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) }
  }, [load])
  const seenKey = `kt_tseen_${whoId}`
  useEffect(() => { setSeenAt(store.get(seenKey) || '') }, [seenKey])

  const nameOf = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m.name])), [members])
  if (!d) return <p className="empty">Đang tải…</p>
  const setDay = (fn) => setD((x) => ({ ...x, day: fn(x.day) }))

  // ---- Số liệu hôm nay ----
  const { routines, day, pool, groups, targets, teamPosts, yday } = d
  const checkOf = (rid) => day.checks.find((c) => c.routine_id === rid)
  const doneR = routines.filter((r) => checkOf(r.id)?.done).length + day.extras.filter((e) => e.done).length
  const totalR = routines.length + day.extras.length
  const nPost = day.posts.filter((p) => p.kind === 'post').length
  const nCmt = day.posts.filter((p) => p.kind === 'comment').length
  const qPost = who.seeding_quota ?? 0
  // Bài trả lời không có chỉ tiêu: có bao nhiêu bài giao cho mình thì trả lời hết (Thiện chốt 06/11)
  const leftMine = targets.filter((t) => (t.status === 'new' && t.assigned_to === who.id) || (t.status === 'taken' && t.taken_by === who.id)).length
  const qCmt = nCmt + leftMine
  // Comment seeding Threads bot giao cho người này hôm nay (tính vào % trong ngày)
  const thDone = new Set((d.th.done || []).map((x) => x.link))
  const thMine = [...d.th.items, ...(d.th.own || [])].filter((x) => x.giao === who.id)
  const thOk = thMine.filter((x) => thDone.has(x.link)).length
  const units = totalR + qPost + qCmt + thMine.length
  const pct = units ? (doneR + Math.min(nPost, qPost) + nCmt + thOk) / units : 0
  const leftT = targets.filter((t) => (t.status === 'new' && t.assigned_to === who.id) || (t.status === 'taken' && t.taken_by === who.id)).length
  const yScores = yday.posts.map((p) => yday.reviewOf[p.id]?.score).filter(Boolean)
  const yAvg = yScores.length ? yScores.reduce((a, b) => a + b, 0) / yScores.length : null
  const fbKey = `kt_fb_${who.id}_${addDays(date, -1)}`
  const fbSeen = !!store.get(fbKey)

  async function toggle(r, patch) {
    if (readOnly) return
    const cur = checkOf(r.id)
    const row = { date, member_id: who.id, routine_id: r.id, done: cur?.done ?? false, note: cur?.note ?? null, ...patch }
    setDay((x) => ({ ...x, checks: [...x.checks.filter((c) => c.routine_id !== r.id), row] }))
    try { await api.saveCheck(row) } catch (x) { notify(x.message, true); load() }
  }

  // Bài bot mới tìm thấy kể từ lần cuối bạn xem
  const freshT = targets.filter((t) => t.status === 'new' && t.created_at > seenAt && t.assigned_to === who.id)
  const lastFound = freshT.reduce((m, t) => (t.created_at > m ? t.created_at : m), '')
  const seeFresh = () => {
    store.set(seenKey, lastFound); setSeenAt(lastFound)
    setPickTab('comment'); scrollToId('seeding')
  }
  const firstName = shortName(who.name)

  // ---- Việc cần làm (ngắn, mỗi dòng 1 việc) ----
  const todo = []
  const goTab = (t) => { setPickTab(t); scrollToId('seeding') }
  todo.push({ ic: '💬', t: leftT === 0 ? 'Đã trả lời hết bài cần trả lời' : `Còn ${leftT} bài cần trả lời`, s: `Hôm nay đã trả lời ${nCmt} bài · có bài mới là trả lời hết`, btn: 'Xem bài', go: () => goTab('comment'), ok: leftT === 0 })
  todo.push({ ic: '📝', t: nPost >= qPost ? `Đủ ${qPost} bài seeding hôm nay` : `Còn ${qPost - nPost} bài seeding`, s: `Đã seeding ${nPost}/${qPost} bài · kho còn ${pool.free.length}+ ý tưởng`, btn: 'Xem ý tưởng', go: () => goTab('post'), ok: nPost >= qPost })
  if (thMine.length) todo.push({ ic: '🧵', t: thOk >= thMine.length ? `Đủ ${thMine.length} comment Threads` : `Còn ${thMine.length - thOk} comment Threads`, s: `Đã comment ${thOk}/${thMine.length} câu · chép comment, mở bài, dán ảnh rồi tích`, btn: 'Xem comment', go: () => goTab('threads'), ok: thOk >= thMine.length })
  return (
    <>
      {/* ---- Đầu trang: 1 dòng tóm tắt ---- */}
      <section className="hero">
        <div className="hero-top">
          <div>
            <div className="hero-hello">{greet()} · {longDate(date)}{who.id !== me.id && ' · đang xem việc của ' + who.name}</div>
            <h1>{who.id === me.id ? `Chào ${firstName}, hôm nay bạn xong ${Math.round(pct * 100)}%` : `${who.name} hôm nay xong ${Math.round(pct * 100)}%`}</h1>
            <div className="bar hero-bar"><span style={{ width: Math.round(pct * 100) + '%' }} /></div>
            <div className="summary">
              <span>Đã seeding <b>{nPost}/{qPost}</b> bài</span>
              <span>Đã trả lời <b>{nCmt}</b> bài</span>
              <span>Còn <b>{leftT}</b> bài cần trả lời</span>
              {thMine.length > 0 && <span>Threads <b>{thOk}/{thMine.length}</b></span>}
              {yAvg && <span>Điểm bot hôm qua <b>★ {yAvg.toFixed(1).replace('.', ',')}</b></span>}
            </div>
          </div>
        </div>
      </section>

      {who.id !== me.id && <div className="viewing">Bạn đang xem việc của <b>{who.name}</b>{readOnly && ' (chỉ xem)'} · <button className="linkbtn" onClick={() => onView?.(null)}>Về việc của tôi</button></div>}

      {!readOnly && freshT.length > 0 && (
        <section className="fresh">
          <span className="fresh-bell">🔔</span>
          <div className="fresh-txt">
            <b>{freshT.length} bài mới giao cho bạn</b>
            <span>Bot vừa tìm thấy lúc {timeVN(lastFound)}. Vào nhận trước khi bài trôi nhé!</span>
          </div>
          <button className="btn sm" onClick={seeFresh}>Xem ngay</button>
        </section>
      )}

      <section className="card">
        <div className="card-h"><h2>Việc cần làm hôm nay</h2></div>
        {(
          <div className="next">
            {todo.map((n, i) => (
              <div key={i} className={'next-item' + (n.ok ? ' done' : ' first')}>
                <span className="next-ic">{n.ic}</span>
                <div className="next-txt">{n.t}{n.s && <span className="sub">{n.s}</span>}</div>
                {!readOnly && <button className={'btn sm' + (n.ok ? ' ghost' : '')} onClick={n.go}>{n.btn}</button>}
              </div>
            ))}
          </div>
        )}
      </section>

      {who.id === me.id && <MySchedule me={me} />}

      <Seeding tab={pickTab} setTab={setPickTab} seenAt={seenAt} who={who} me={me} readOnly={readOnly} targets={targets} pool={pool}
        teamPosts={teamPosts} groups={groups} nameOf={nameOf} date={date} nPost={nPost} qPost={qPost} nCmt={nCmt} qCmt={qCmt} reload={load}
        th={d.th} thMine={thMine} thDone={thDone} />

      <div className="grid2">
        <Feedback yday={yday} seen={fbSeen} onSeen={() => store.set(fbKey, '1')} />
        <Tasks routines={routines} day={day} setDay={setDay} checkOf={checkOf} toggle={toggle} date={date} who={who} reload={load} doneR={doneR} totalR={totalR} readOnly={readOnly} />
      </div>

      <SeedLog day={day} setDay={setDay} nPost={nPost} nCmt={nCmt} qPost={qPost} qCmt={qCmt} onAdd={() => setQuick({})} readOnly={readOnly} />

      {!readOnly && <button className={'fab' + (hasNav ? ' with-nav' : '')} onClick={() => setQuick({})}><span>+</span>Thêm link</button>}
      {quick && (
        <QuickAdd preset={quick} who={who} date={date} groups={groups} ideas={pool.taken} onClose={() => setQuick(null)}
          onSaved={(row) => { if (row) setDay((x) => ({ ...x, posts: [...x.posts, row] })); setQuick(null); load() }} />
      )}
    </>
  )
}

function StepHead({ no, done, title, hint, right }) {
  return (
    <div className="card-h">
      <span className={'step-no' + (done ? ' done' : '')}>{done ? '✓' : no}</span>
      <h2>{title}</h2>
      {right && <span className="count">{right}</span>}
      {hint && <div className="hint sub">{hint}</div>}
    </div>
  )
}

// ---- Bước 1: góp ý của bot cho hôm qua ----
function Feedback({ yday, seen, onSeen }) {
  const { posts, reviewOf, fb } = yday
  const rv = posts.map((p) => reviewOf[p.id]).filter(Boolean)
  const scores = rv.map((r) => r.score).filter(Boolean)
  const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : null
  const live = rv.filter((r) => r.status === 'live').length
  const bad = rv.filter((r) => r.status === 'removed' || r.status === 'hidden').length
  return (
    <section className="card" id="s1">
      <StepHead no={1} done={seen || !fb} title="Góp ý hôm qua" right={avg && `★ ${avg}/5`} hint="Mỗi sáng bot đọc bài đăng và bài trả lời hôm qua của bạn rồi góp ý." />
      {!fb && posts.length === 0 && (
        <div className="all-done"><Mascot who="kyky" pose="sleeping" className="" /><div className="sub">Hôm qua chưa có bài nào để chấm. Hôm nay mình làm thật tốt nhé!</div></div>
      )}
      {!fb && posts.length > 0 && <p className="empty">Bot chưa chấm xong (thường xong khoảng 8h–8h30 sáng).</p>}
      {fb && (
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <Mascot who="kyky" pose={avg >= 4 ? 'cheer' : avg && avg < 3 ? 'thinking' : 'idea'} className="" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="bubble" style={{ marginTop: 0, background: 'var(--cream)', boxShadow: 'none' }}>{fb.text}</div>
            {rv.length > 0 && <div className="detect"><span className="chip ok">{live}/{rv.length} còn sống</span>{bad > 0 && <span className="chip bad">{bad} bị gỡ/ẩn</span>}</div>}
          </div>
        </div>
      )}
      {posts.length > 0 && (
        <details className="more" onToggle={(e) => e.currentTarget.open && onSeen()}>
          <summary>Xem góp ý từng bài ({posts.length})</summary>
          {posts.map((p, i) => (
            <div key={p.id} className="post">
              <span className={'num' + (p.kind === 'comment' ? ' c' : '')}>{i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <a className="link" href={p.url} target="_blank" rel="noreferrer">{p.url}</a>
                <div className="meta"><span className={'chip' + (p.kind === 'comment' ? ' c' : '')}>{KIND_SHORT[p.kind]}</span>{p.group_name}{p.question && <span>· {p.question}</span>}</div>
                <Review r={reviewOf[p.id]} kind={p.kind} />
              </div>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}

// ---- Bước 2: nhận việc (cơ hội comment + thẻ gợi ý bài đăng) ----
// Chữ dài: cắt còn N dòng, bấm để xem hết.
// Đo chữ có bị cắt thật trên màn hình (không đoán theo số ký tự): trên điện thoại 1 dòng chỉ ~35 chữ,
// đoán theo 60 ký tự/dòng làm câu hỏi bị cắt "…" mà không có nút Xem hết (Thiện báo 11/11).
function useCut(ref, deps) {
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // Đo cả 2 cách: scrollHeight (Chrome) và chiều cao thật khi mở hết so với lúc cắt (Safari iPhone
    // có lúc báo scrollHeight = clientHeight dù chữ đã bị cắt "…")
    const check = () => {
      if (el.classList.contains('open')) return
      const shown = el.getBoundingClientRect().height
      const st = el.style, keep = [st.webkitLineClamp, st.display, st.overflow, st.maxHeight]
      st.webkitLineClamp = 'unset'; st.display = 'block'; st.overflow = 'visible'; st.maxHeight = 'none'
      const full = el.getBoundingClientRect().height
      ;[st.webkitLineClamp, st.display, st.overflow, st.maxHeight] = keep
      setCut(el.scrollHeight > el.clientHeight + 1 || full > shown + 2)
    }
    check()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null
    ro?.observe(el)
    return () => ro?.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return cut
}

function ClampText({ text, lines, open, onCut }) {
  const ref = useRef(null)
  const cut = useCut(ref, [text, lines, open])
  useEffect(() => { if (!open) onCut?.(cut) }, [cut, open, onCut])
  return <div ref={ref} className={'clamp' + (open ? ' open' : '')} style={{ WebkitLineClamp: open ? 'unset' : lines }}>{text}</div>
}

// Thẻ ý tưởng: câu hỏi + câu trả lời dùng chung 1 nút. Ô nào bị cắt cũng hiện nút, bấm là mở CẢ HAI ô.
function IdeaQA({ q, ans, lines = 4 }) {
  const [open, setOpen] = useState(false)
  const [cutQ, setCutQ] = useState(false)
  const [cutA, setCutA] = useState(false)
  const btn = (cutQ || cutA || open) && <button type="button" className="linkbtn" onClick={() => setOpen((v) => !v)}>{open ? 'Thu gọn' : 'Xem hết'}</button>
  return (
    <>
      <div className="icell iq" data-l="Câu hỏi"><ClampText text={q} lines={lines} open={open} onCut={setCutQ} />{!ans && btn}</div>
      <div className="icell ians" data-l="Câu trả lời">{ans ? <><ClampText text={ans} lines={lines} open={open} onCut={setCutA} />{btn}</> : <span className="sub">—</span>}</div>
    </>
  )
}

// Bài cần trả lời: nội dung bài là link mở bài gốc, cắt 2 dòng; bị cắt thì có nút Xem hết ngay dưới
// Chép chữ vào bộ nhớ tạm (điện thoại cũ không có clipboard API thì dùng cách chọn chữ)
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* thử cách dưới */ }
  const ta = document.createElement('textarea')
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length)
  let ok = false
  try { ok = document.execCommand('copy') } catch { ok = false }
  ta.remove()
  return ok
}

// Bài cần trả lời: nội dung bài là CHỮ THƯỜNG (bôi đen, chép được; trước là link nên trên điện thoại
// giữ tay vào là mở link, không bôi được — Thiện báo 13/11). Mở bài gốc bằng nút riêng; có nút Chép nội dung.
function TargetText({ t, href }) {
  const notify = useToast()
  const ref = useRef(null)
  const [open, setOpen] = useState(false)
  const cut = useCut(ref, [t.question, open])
  return (
    <>
      <div ref={ref} className={'tbody' + (open ? ' open' : '')}>{t.question}</div>
      <div className="tacts">
        {(cut || open) && <button type="button" className="linkbtn" onClick={() => setOpen((v) => !v)}>{open ? 'Thu gọn' : 'Xem hết'}</button>}
        <button type="button" className="linkbtn" onClick={async () => { const ok = await copyText(t.question); notify(ok ? 'Đã chép nội dung bài' : 'Không chép được, hãy bôi đen chữ để chép', !ok) }}>Chép nội dung</button>
        <a className="linkbtn" href={href} target="_blank" rel="noreferrer">Mở bài gốc ↗</a>
      </div>
    </>
  )
}

// Thẻ câu hỏi nguyên văn: nguồn/giờ/số lần/câu trả lời lưu ở cột angle dạng "meta:{json}"
function ideaMeta(i) {
  if (!i.angle?.startsWith('meta:')) return null
  try { return JSON.parse(i.angle.slice(5)) } catch { return null }
}
function Seeding({ tab, setTab, seenAt, who, me, readOnly, targets, pool, teamPosts, groups, nameOf, date, nPost, qPost, nCmt, qCmt, reload, th, thMine, thDone }) {
  const notify = useToast()
  const [busy, setBusy] = useState(null)
  const [openForm, setOpenForm] = useState(null) // id của dòng đang mở ô nhập
  const [gFilter, setGFilter] = useState('') // lọc bài cần trả lời theo group
  const run = async (id, fn, ok) => {
    setBusy(id)
    try { await fn(); if (ok) notify(ok) } catch (x) { notify(x.message, true) }
    await reload(); setBusy(null)
  }
  const nm = (id) => (id === me.id ? 'Bạn' : shortName(nameOf[id] || 'Người khác'))
  const done = () => { setOpenForm(null); reload() }

  // ---- Ý tưởng seeding: 30 câu chưa ai làm + câu đã seeding hôm nay ----
  const postOf = Object.fromEntries(teamPosts.filter((p) => p.idea_id).map((p) => [p.idea_id, p]))
  const doneToday = pool.taken.filter((i) => postOf[i.id] && postOf[i.id].date === date)
  const ideaRows = [...pool.free, ...doneToday]

  // ---- Bài cần trả lời ----
  const rank = (t) => (t.taken_by === who.id ? 4 : 0) + (t.assigned_to === who.id ? 2 : 0) + (t.status === 'new' ? 1 : 0)
  const openT = targets.filter((t) => t.status === 'new' || t.status === 'taken').sort((a, b) => rank(b) - rank(a) || (b.created_at > a.created_at ? 1 : -1))
  const doneT = targets.filter((t) => t.status === 'commented' && (vnDate(t.taken_at) || t.date) === date)
  const skippedT = targets.filter((t) => t.status === 'skipped')
  const myOpen = openT.filter((t) => t.assigned_to === who.id || t.taken_by === who.id).length
  const canAct = (t) => t.status === 'new' || (t.status === 'taken' && t.taken_by === who.id)
  const you = who.id === me.id ? 'Bạn' : shortName(who.name)

  return (
    <section className="card zone" id="seeding">
      <div className="card-h"><h2>Việc cần seeding</h2><span className="sub">Chỉ seeding ở group Hội review đề Aptis có tâm</span></div>
      <div className="seg">
        <button className={tab === 'comment' ? 'on' : ''} onClick={() => setTab('comment')}>Bài cần trả lời {myOpen > 0 && <span className="count">{myOpen}</span>}</button>
        <button className={tab === 'post' ? 'on' : ''} onClick={() => setTab('post')}>Ý tưởng seeding <span className="count">{pool.free.length}</span></button>
        <button className={tab === 'threads' ? 'on' : ''} onClick={() => setTab('threads')}>Comment Threads {thMine.length - thMine.filter((x) => thDone.has(x.link)).length > 0 && <span className="count">{thMine.length - thMine.filter((x) => thDone.has(x.link)).length}</span>}</button>
      </div>

      {tab === 'threads' && <ThreadsSeed who={who} me={me} readOnly={readOnly} date={date} th={th} items={thMine} doneSet={thDone} reload={reload} />}

      {tab === 'comment' && (
        <>
          <div className="list-count">{you} đã trả lời <b>{nCmt}</b> bài hôm nay, còn <b>{qCmt - nCmt}</b> bài chưa trả lời. Bấm “Mở bài gốc” để vào bài trên Facebook.</div>
          <div className="gtags">
            <button className={gFilter === '' ? 'on' : ''} onClick={() => setGFilter('')}>Tất cả <span>{openT.length + doneT.length}</span></button>
            {POST_GROUPS.map((g) => <button key={g} className={gFilter === g ? 'on' : ''} onClick={() => setGFilter(g)}>{GROUP_SHORT[g] || g} <span>{[...openT, ...doneT].filter((t) => t.group_name === g).length}</span></button>)}
          </div>
          {openT.length + doneT.length === 0 && <div className="all-done"><Mascot who="kyky" pose="search" className="" /><div className="sub">Chưa có bài nào. Bot vào group khoảng 3 tiếng một lần, có bài mới sẽ báo ở đầu trang.</div></div>}
          <div className="ideas two scroll-list">
            {[...openT, ...doneT].filter((t) => !gFilter || t.group_name === gFilter).map((t) => {
              const forMe = t.assigned_to === who.id
              return (
                <article key={t.id} className={'idea tcard' + (t.status === 'commented' ? ' mine' : t.taken_by && t.taken_by !== who.id ? ' taken' : '')}>
                  <div className="idea-top">
                    <span className="sub">{t.group_name} · {ddmm(t.date)}</span>
                    {t.assigned_to && <span className={'chip ' + (forMe ? 'mine' : '')}>Giao cho {forMe ? (who.id === me.id ? 'bạn' : shortName(who.name)) : shortName(nameOf[t.assigned_to] || '')}</span>}
                    {t.status === 'new' && t.created_at > seenAt && <span className="chip new">Mới</span>}
                    {t.status === 'commented' && <span className="chip ok">Đã seeding</span>}
                    {t.status !== 'commented' && t.date < date && (() => {
                      const n = Math.round((Date.parse(date) - Date.parse(t.date)) / 864e5)
                      return <span className={'chip ' + (n >= 3 ? 'bad' : 'warn')}>{n === 1 ? 'Tồn từ hôm qua' : `Tồn ${n} ngày`}</span>
                    })()}
                  </div>
                  <TargetText t={t} href={postHref(t)} />
                  {t.angle && <div className="kv"><b>Gợi ý trả lời:</b> {t.angle}</div>}
                  {t.status === 'commented' && (
                    <div className="said">✓ {nm(t.taken_by)} đã seeding{t.comment_text && <>: <b>“{t.comment_text}”</b></>} · bot kiểm tra sáng mai</div>
                  )}
                  {t.status === 'taken' && t.taken_by !== who.id && <div className="sub">{nm(t.taken_by)} đang làm</div>}
                  {!readOnly && canAct(t) && (openForm === t.id
                    ? <SeedForm textOnly onCancel={() => setOpenForm(null)} onSave={async (_url, text) => {
                        await api.answerTarget(t.id, text)
                        notify('Đã ghi. Cảm ơn bạn!'); done()
                      }} />
                    : <div className="foot">
                        <button className="btn sm" onClick={() => setOpenForm(t.id)}>Đã seeding</button>
                        <button className="btn sm ghost" disabled={busy === t.id} onClick={() => run(t.id, () => api.setTargetStatus(t.id, 'skipped'), 'Đã bỏ qua')}>Bỏ qua</button>
                      </div>)}
                </article>
              )
            })}
          </div>
          {skippedT.length > 0 && (
            <details className="more skipped">
              <summary>Đã bỏ qua ({skippedT.length}) · xem lại</summary>
              {skippedT.map((t) => (
                <div key={t.id} className="skip-row">
                  <div className="skip-txt"><div>{t.question}</div><span className="sub">{t.group_name} · {ddmm(t.date)}</span></div>
                  {!readOnly && <button className="btn sm ghost" disabled={busy === t.id} onClick={() => run(t.id, () => api.setTargetStatus(t.id, 'new'), 'Đã đưa lại vào danh sách')}>Đưa lại vào danh sách</button>}
                </div>
              ))}
            </details>
          )}
        </>
      )}

      {tab === 'post' && (
        <>
          <div className="list-count">{you} đã seeding <b>{nPost}/{qPost}</b> bài hôm nay. Câu hỏi và câu trả lời nguyên văn trong Zalo: viết bài từ trang Kỳ Tích, đừng đóng vai người hỏi.</div>
          {ideaRows.length === 0 && <div className="all-done"><Mascot who="kyky" pose="idea" className="" /><div className="sub">Kho ý tưởng đang trống. Bot nạp câu hỏi Zalo mỗi sáng khoảng 8h.</div></div>}
          {ideaRows.length > 0 && (
            <div className="itable">
              <div className="irow ihead"><span>Câu hỏi</span><span>Câu trả lời</span><span></span><span></span></div>
              {ideaRows.map((i) => {
                const ans = ideaMeta(i)?.ans || ''
                const post = postOf[i.id]
                return (
                  <div key={i.id} className={'irow' + (post ? ' got' : openForm === i.id ? ' doing' : '')}>
                    <IdeaQA q={i.question || i.topic} ans={ans} />
                    <div className="iwho">
                      {post && <><span className="iwho-got">✓ {nm(post.member_id)} đã seeding</span><a className="mini" href={post.url} target="_blank" rel="noreferrer">{post.group_name || 'xem bài'} ↗</a></>}
                      {!post && !readOnly && openForm === i.id && (
                        <SeedForm groups={groups} onCancel={() => setOpenForm(null)} onSave={async (url, _t, g) => {
                          await api.takeIdea(i.id)
                          await api.addPost({ date, member_id: who.id, url, group_id: g.id, group_name: g.name, kind: 'post', idea_id: i.id })
                          notify('Đã ghi. Cảm ơn bạn!'); done()
                        }} />
                      )}
                    </div>
                    <div className="iact">
                      {!post && !readOnly && openForm !== i.id && <>
                        <button className="btn sm" onClick={() => setOpenForm(i.id)}>Đã seeding</button>
                        <button className="btn sm ghost" disabled={busy === i.id} onClick={() => run(i.id, () => api.skipIdea(i.id))}>Bỏ qua</button>
                      </>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}

const xungHo = (t = '') => (/(^|[^\p{L}])(tớ|cậu)([^\p{L}]|$)/iu.test(t) ? 'tớ - cậu' : /(^|[^\p{L}])(m|b|mình|bạn)([^\p{L}]|$)/iu.test(t) ? 'm - b' : '')

// Comment seeding Threads: bot chia mỗi ngày cho từng người (Thiện yêu cầu 17/11). Chép comment, mở bài, mở ảnh để chép
// dán vào Threads, xong tích "Đã comment" (lưu bảng threads_seed_done, bot tính vào tin tiến độ).
function ThreadsSeed({ who, me, readOnly, date, th, items, doneSet, reload }) {
  const notify = useToast()
  const [busy, setBusy] = useState(null)
  const you = who.id === me.id ? 'Bạn' : shortName(who.name)
  const ok = items.filter((x) => doneSet.has(x.link)).length
  const seedItems = items.filter((x) => !x.nv), ownItems = items.filter((x) => x.nv)
  const tickBox = (x, done) => !readOnly && th.done !== null && (
    <label className="th-tick"><input type="checkbox" checked={done} disabled={busy === x.link} onChange={(e) => tick(x, e.target.checked)} /> Đã comment</label>
  )
  const copy = (t) => navigator.clipboard.writeText(t).then(() => notify('Đã chép comment'), () => notify('Không chép được, bôi đen để chép nhé', true))
  async function tick(x, on) {
    setBusy(x.link)
    try { on ? await api.markThreadsDone(date, x.link, who.id) : await api.unmarkThreadsDone(date, x.link); if (on) notify('Đã ghi. Cảm ơn bạn!') } catch (e) { notify(e.message, true) }
    await reload(); setBusy(null)
  }
  return (
    <>
      <div className="list-count">{you} đã comment <b>{ok}/{items.length}</b> câu Threads hôm nay, gồm bài người khác và bài của nick Kỳ Tích. Comment bằng nick Threads của bạn, đăng xong tích "Đã comment".</div>
      {th.done === null && items.length > 0 && <div className="sub" style={{ margin: '6px 0' }}>Ô tích chưa dùng được (đang chờ bật bảng dữ liệu).</div>}
      {items.length === 0 && <div className="all-done"><Mascot who="kyky" pose="search" className="" /><div className="sub">Hôm nay chưa có comment Threads nào giao cho {you === 'Bạn' ? 'bạn' : you}.</div></div>}
      {seedItems.length > 0 && <h3 className="th-h">Bài người khác <span className="sub">{seedItems.filter((x) => doneSet.has(x.link)).length}/{seedItems.length}</span></h3>}
      <div className="ideas two scroll-list">
        {seedItems.map((x) => {
          const done = doneSet.has(x.link)
          return (
            <article key={x.link} className={'idea tcard' + (done ? ' mine' : '')}>
              <div className="idea-top">
                {/* Bạn comment bằng nick Threads của mình (Thiện chốt 17/11): không hiện nick tool, chỉ ghi xưng hô của câu */}
                {(() => { const xh = xungHo(x.comment); return xh && <span className="sub">Xưng {xh}, sửa cho hợp giọng bạn</span> })()}
                {x.anh && <span className="chip c">Kèm ảnh</span>}
                {done && <span className="chip ok">Đã comment</span>}
              </div>
              <div className="th-text open">{x.comment}</div>
              <div className="foot" style={{ flexWrap: 'wrap' }}>
                <button className="btn sm ghost" onClick={() => copy(x.comment || '')}>Chép comment</button>
                <a className="btn sm ghost" href={x.link} target="_blank" rel="noreferrer">Mở bài ↗</a>
                {x.anh_url ? <a className="btn sm ghost" href={x.anh_url} target="_blank" rel="noreferrer">Mở ảnh ↗</a>
                  : x.anh && <span className="sub">Ảnh: {x.anh} (chưa có link)</span>}
                {tickBox(x, done)}
              </div>
            </article>
          )
        })}
      </div>
      {ownItems.length > 0 && <>
        <h3 className="th-h">Bài của mình <span className="sub">{ownItems.filter((x) => doneSet.has(x.link)).length}/{ownItems.length} · bài các nick Kỳ Tích vừa đăng, vào comment có nhắc Aptis Kỳ Tích</span></h3>
        <div className="ideas two scroll-list">
          {ownItems.map((x) => {
            const done = doneSet.has(x.link)
            return (
              <article key={x.link} className={'idea tcard' + (done ? ' mine' : '')}>
                <div className="idea-top">
                  {x.nv.xung_ho && <span className="sub">Xưng {x.nv.xung_ho}, sửa cho hợp giọng bạn</span>}
                  {done && <span className="chip ok">Đã comment</span>}
                </div>
                {x.chu && <div className="sub th-text">Bài: {x.chu}</div>}
                <div className="th-text open">{x.nv.chu ? <><b>Gợi ý:</b> {x.nv.chu}</> : <i>Tự viết 1 câu có nhắc Aptis Kỳ Tích.</i>}</div>
                <div className="foot" style={{ flexWrap: 'wrap' }}>
                  {x.nv.chu && <button className="btn sm ghost" onClick={() => copy(x.nv.chu)}>Chép câu gợi ý</button>}
                  <a className="btn sm ghost" href={x.link} target="_blank" rel="noreferrer">Mở bài ↗</a>
                  {tickBox(x, done)}
                </div>
              </article>
            )
          })}
        </div>
      </>}
    </>
  )
}

// Bot không lấy được link riêng của bài (hay gặp ở bài ẩn danh) thì lưu "link group#đầu bài":
// mở trang tìm kiếm trong group theo câu đầu bài để ra đúng bài
function postHref(t) {
  const u = t.url || ''
  if (/\/(posts|permalink)\//.test(u) || !u.includes('#')) return u
  const [base, hash] = u.split('#')
  const words = (t.question || decodeURIComponent(hash).replace(/-/g, ' ')).replace(/\s+/g, ' ').trim().split(' ').slice(0, 8).join(' ')
  return base.replace(/\/$/, '') + '/search/?q=' + encodeURIComponent(words)
}

// Ô nhập khi bấm "Đã seeding": link (+ nội dung đã comment với bài cần trả lời)
function SeedForm({ textOnly, groups, onSave, onCancel }) {
  const notify = useToast()
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [gid, setGid] = useState('')
  const [busy, setBusy] = useState(false)
  const allowed = (groups || []).filter((g) => POST_GROUPS.includes(g.name))
  const det = groups && /^https?:\/\//i.test(url.trim()) ? detectLink(url.trim(), groups) : null
  async function save(e) {
    e.preventDefault()
    const u = url.trim()
    if (textOnly) {
      if (text.trim().length < 5) return notify('Dán nội dung bạn đã seeding.', true)
      setBusy(true)
      try { return await onSave(null, text.trim(), null) } catch (x) { notify(x.message, true); return setBusy(false) }
    }
    if (!/^https?:\/\/\S+$/i.test(u)) return notify('Dán link seeding, bắt đầu bằng https://', true)
    let g = null
    if (groups) {
      if (det?.group && !POST_GROUPS.includes(det.group.name)) return notify('Chỉ seeding ở group Hội review đề Aptis có tâm.', true)
      g = det?.group || allowed.find((x) => x.id === gid)
      if (!g) return notify('Chọn group bạn đã seeding.', true)
    }
    setBusy(true)
    try { await onSave(u, text.trim(), g) } catch (x) { notify(x.message, true); setBusy(false) }
  }
  return (
    <form className="seedform" onSubmit={save}>
      {!textOnly && <input className="input" placeholder="Dán link seeding" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus />}
      {groups && det && !det.group && (
        <select className="input" value={gid} onChange={(e) => setGid(e.target.value)}>
          <option value="">Seeding ở group nào?</option>
          {allowed.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      )}
      {textOnly && <textarea className="input" placeholder="Dán nội dung bạn đã seeding vào bài này" value={text} onChange={(e) => setText(e.target.value)} autoFocus />}
      <div className="row">
        <button className="btn sm" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        <button type="button" className="btn sm ghost" onClick={onCancel}>Huỷ</button>
      </div>
    </form>
  )
}

// ---- Bước 3a: việc cố định + phát sinh ----
function Tasks({ routines, day, setDay, checkOf, toggle, date, who, reload, doneR, totalR, readOnly }) {
  const notify = useToast()
  const [title, setTitle] = useState('')
  async function add(e) {
    e.preventDefault()
    if (!title.trim()) return
    try {
      const row = await api.addExtra({ date, member_id: who.id, title: title.trim() })
      setDay((x) => ({ ...x, extras: [...x.extras, row] })); setTitle('')
    } catch (x) { notify(x.message, true) }
  }
  async function toggleExtra(t) {
    setDay((x) => ({ ...x, extras: x.extras.map((e) => (e.id === t.id ? { ...e, done: !e.done } : e)) }))
    try { await api.updateExtra(t.id, { done: !t.done }) } catch (x) { notify(x.message, true); reload() }
  }
  async function removeExtra(t) {
    if (!confirm(`Xoá việc "${t.title}"?`)) return
    setDay((x) => ({ ...x, extras: x.extras.filter((e) => e.id !== t.id) }))
    try { await api.deleteExtra(t.id) } catch (x) { notify(x.message, true); reload() }
  }
  return (
    <section className="card" id="s3">
      <StepHead no={3} done={totalR > 0 && doneR >= totalR} title="Việc hằng ngày" right={`${doneR}/${totalR}`} hint="Xong việc nào thì tích việc đó. Có thể ghi chú ngắn." />
      {routines.length === 0 && day.extras.length === 0 && <p className="empty">Chưa có việc cố định. Thiện thêm ở Cài đặt.</p>}
      {routines.map((r) => {
        const c = checkOf(r.id)
        return (
          <div key={r.id} className={'task' + (c?.done ? ' done' : '')}>
            <button className={'check' + (c?.done ? ' on' : '')} aria-label="Đánh dấu xong" onClick={() => toggle(r, { done: !c?.done })}>{c?.done ? '✓' : ''}</button>
            <div className="task-body">
              <div className="task-title">{r.title}</div>
              {r.note && <div className="task-note">{r.note}</div>}
              <NoteInput value={c?.note || ''} onSave={(note) => toggle(r, { note: note || null })} />
            </div>
          </div>
        )
      })}
      {day.extras.map((t) => (
        <div key={t.id} className={'task' + (t.done ? ' done' : '')}>
          <button className={'check' + (t.done ? ' on' : '')} aria-label="Đánh dấu xong" onClick={() => toggleExtra(t)}>{t.done ? '✓' : ''}</button>
          <div className="task-body"><div className="task-title">{t.title}</div><div className="task-note">Việc phát sinh</div></div>
          <button className="x" aria-label="Xoá" onClick={() => removeExtra(t)}>×</button>
        </div>
      ))}
      {!readOnly && (
        <form className="row" onSubmit={add} style={{ marginTop: 10 }}>
          <input className="input" placeholder="+ Thêm việc phát sinh" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="btn soft">Thêm</button>
        </form>
      )}
    </section>
  )
}

function NoteInput({ value, onSave }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <input className="note-input" placeholder="+ ghi chú" value={v} onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v.trim())} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  )
}

// ---- Bước 3b: seeding đã ghi hôm nay ----
function SeedLog({ day, setDay, nPost, nCmt, qPost, qCmt, onAdd, readOnly }) {
  const notify = useToast()
  async function remove(p) {
    if (!confirm('Xoá dòng seeding này?')) return
    setDay((x) => ({ ...x, posts: x.posts.filter((y) => y.id !== p.id) }))
    try { await api.deletePost(p.id) } catch (x) { notify(x.message, true) }
  }
  const Bar = ({ label, n, q }) => (
    <div className="mbar" style={{ gridTemplateColumns: '78px 1fr 44px' }}>
      <span>{label}</span>
      <div className={'bar' + (q > 0 && n >= q ? ' full' : '')}><span style={{ width: (q ? Math.min(100, (n / q) * 100) : n ? 100 : 0) + '%' }} /></div>
      <span className="n" style={{ color: q > 0 && n >= q ? 'var(--green)' : undefined }}>{n}/{q}</span>
    </div>
  )
  return (
    <section className="card" id="s-log">
      <StepHead no={3} done={nPost >= qPost && nCmt >= qCmt} title="Bài đã làm hôm nay" right={`${day.posts.length} link`} hint="Mọi link bài đăng và bài trả lời trong ngày." />
      <Bar label="Bài đăng" n={nPost} q={qPost} />
      <Bar label="Bài trả lời" n={nCmt} q={Math.max(qCmt, nCmt)} />
      <div className="rule">🚫 <b>Không đóng vai học viên.</b> Không chép nguyên tin nhắn Zalo của khách. Không dán link trơ trọi hay văn mẫu lặp lại. Đăng từ nick/trang Kỳ Tích hoặc trả lời câu hỏi thật.</div>
      {day.posts.length === 0 && <p className="empty">Chưa có link nào hôm nay.</p>}
      {day.posts.map((p, i) => (
        <div key={p.id} className="post">
          <span className={'num' + (p.kind === 'comment' ? ' c' : '')}>{i + 1}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <a className="link" href={p.url} target="_blank" rel="noreferrer">{p.url}</a>
            <div className="meta"><span className={'chip' + (p.kind === 'comment' ? ' c' : '')}>{KIND_SHORT[p.kind]}</span>{p.group_name}{p.created_at && <span>· {timeVN(p.created_at)}</span>}</div>
            {p.question && <div className="meta">Bài gốc: {p.question}</div>}
          </div>
          {!readOnly && <button className="x" aria-label="Xoá" onClick={() => remove(p)}>×</button>}
        </div>
      ))}
      {!readOnly && <button className="btn ghost block" style={{ marginTop: 10 }} onClick={onAdd}>+ Thêm link khác</button>}
    </section>
  )
}

// ---- Bảng ghi seeding nhanh: dán link là tự đoán loại + group ----
function QuickAdd({ preset, who, date, groups, ideas, onClose, onSaved }) {
  const notify = useToast()
  const target = preset.target
  const [url, setUrl] = useState('')
  const [kind, setKind] = useState(preset.kind || 'post')
  const [groupId, setGroupId] = useState(target?.group_id || store.get('kt_last_group') || '')
  const [other, setOther] = useState('')
  const [question, setQuestion] = useState('')
  const [ideaId, setIdeaId] = useState(preset.ideaId || '')
  const [auto, setAuto] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  function onUrl(v) {
    setUrl(v)
    if (!/^https?:\/\//i.test(v.trim()) || target) return setAuto(null)
    const det = detectLink(v.trim(), groups)
    setAuto(det)
    if (!preset.kind) setKind(det.kind)
    if (det.group) setGroupId(det.group.id)
  }
  async function paste() {
    try { const t = await navigator.clipboard.readText(); onUrl(t.trim()) } catch { notify('Không đọc được clipboard, bạn dán tay nhé', true) }
  }
  async function save(e) {
    e.preventDefault()
    setErr('')
    const u = url.trim()
    if (!/^https?:\/\/\S+$/i.test(u)) return setErr(kind === 'comment' ? 'Dán link comment (hoặc link bài gốc), bắt đầu bằng https://' : 'Dán link bài đăng, bắt đầu bằng https://')
    setBusy(true)
    try {
      if (target) {
        await api.completeTarget(target.id, u)
        notify('Đã ghi. Cảm ơn bạn!')
        return onSaved(null)
      }
      const g = groups.find((x) => x.id === groupId)
      if (!g && !other.trim()) { setBusy(false); return setErr('Chọn group (hoặc ghi tên group khác).') }
      if (g) store.set('kt_last_group', g.id)
      const row = await api.addPost({ date, member_id: who.id, url: u, group_id: g?.id ?? null, group_name: g?.name ?? other.trim(), kind, question: kind === 'comment' ? question.trim() || null : null, idea_id: kind === 'post' ? ideaId || null : null })
      notify(kind === 'comment' ? 'Đã ghi comment 🎉' : 'Đã ghi bài đăng 🎉')
      onSaved(row)
    } catch (x) { setErr(x.message); setBusy(false) }
  }
  const myIdeas = ideas.filter((i) => i.taken_by === who.id || i.assigned_to === who.id)

  return (
    <Sheet onClose={onClose}>
      <form onSubmit={save}>
        <div className="sheet-h">
          <Mascot who="kyky" pose={target ? 'checklist' : 'idea'} className="" />
          <div><h2>{target ? 'Đã trả lời xong?' : 'Thêm link'}</h2><div className="sub">{target ? 'Dán link bài trả lời của bạn' : 'Dán link, web tự nhận ra loại bài và group'}</div></div>
        </div>
        {target && <div className="form-box" style={{ marginTop: 0, marginBottom: 12 }}><b>{target.question}</b><div className="sub">{target.group_name}</div></div>}
        {!target && (
          <div className="seg" style={{ marginBottom: 12 }}>
            {Object.entries(KIND).map(([k, v]) => <button type="button" key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{v}</button>)}
          </div>
        )}
        <div className="field">
          <label>{kind === 'comment' ? 'Link comment' : 'Link bài đăng'} <span className="req">*</span></label>
          <div className="row">
            <input className="input" type="url" inputMode="url" placeholder="https://www.facebook.com/groups/…" value={url} onChange={(e) => onUrl(e.target.value)} autoFocus />
            <button type="button" className="btn soft sm" style={{ minHeight: 46 }} onClick={paste}>Dán</button>
          </div>
          {kind === 'comment' && <div className="mini" style={{ marginTop: 4 }}>Bấm vào giờ đăng của comment để lấy link. Không lấy được thì dán link bài gốc.</div>}
          {auto && (
            <div className="detect">
              <span className="chip ok">✓ Nhận ra: {KIND_SHORT[auto.kind]}</span>
              {auto.group ? <span className="chip ok">✓ {auto.group.name}</span> : <span className="chip warn">Chưa nhận ra group, chọn bên dưới</span>}
            </div>
          )}
        </div>
        {!target && (
          <>
            <div className="field">
              <label>Group <span className="req">*</span></label>
              <select className="input" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">— Chọn group —</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                <option value="__other">Group khác…</option>
              </select>
              {groupId === '__other' && <input className="input" style={{ marginTop: 6 }} placeholder="Tên group" value={other} onChange={(e) => setOther(e.target.value)} />}
            </div>
            {kind === 'comment' && (
              <div className="field">
                <label>Bài gốc hỏi gì <span className="sub">(tuỳ chọn)</span></label>
                <input className="input" placeholder="1 dòng, tự viết lại, không ghi tên người đăng" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
              </div>
            )}
            {kind === 'post' && ideas.length > 0 && (
              <div className="field">
                <label>Viết từ ý tưởng nào <span className="sub">(tuỳ chọn)</span></label>
                <select className="input" value={ideaId} onChange={(e) => setIdeaId(e.target.value)}>
                  <option value="">— Không —</option>
                  {(myIdeas.length ? myIdeas : ideas).map((i) => <option key={i.id} value={i.id}>{i.topic}</option>)}
                </select>
              </div>
            )}
          </>
        )}
        {err && <div className="err">{err}</div>}
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="btn ghost" onClick={onClose}>Huỷ</button>
          <button className="btn" style={{ flex: 1 }} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Sheet>
  )
}
