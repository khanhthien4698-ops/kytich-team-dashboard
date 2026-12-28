import { useEffect, useRef, useState } from 'react'
import { sb } from '../lib/api.js'
import { useToast } from '../App.jsx'

// Ảnh trong kho riêng tư threads-kho (28/12, Thiện yêu cầu): xem ngay trong thẻ bài, bấm là tải file gốc giữ nguyên tên.
const BUCKET = 'threads-kho'

// Link ký tạm 1 giờ cho danh sách tên ảnh. Ảnh không có trong kho thì không có link.
export function useAnhUrls(names) {
  const [urls, setUrls] = useState({})
  const asked = useRef(new Set())
  const key = [...new Set(names.filter(Boolean))].sort().join('|')
  useEffect(() => {
    const need = key.split('|').filter((p) => p && !asked.current.has(p))
    if (!need.length || !sb.storage) return
    need.forEach((p) => asked.current.add(p))
    sb.storage.from(BUCKET).createSignedUrls(need, 3600).then(({ data }) => {
      if (data) setUrls((u) => ({ ...u, ...Object.fromEntries(data.filter((x) => x.signedUrl && !x.error).map((x) => [x.path, x.signedUrl])) }))
    })
  }, [key])
  return urls
}

export function useTaiAnh() {
  const notify = useToast()
  return async (name) => {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(name, 600, { download: name })
    if (error || !data?.signedUrl) return notify('Không tải được ảnh', true)
    const a = document.createElement('a'); a.href = data.signedUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  }
}

// Chưa có link thì không hiện gì (không để khung trống)
export function AnhBam({ name, url, onTai, nho }) {
  if (!name || !url) return null
  return (
    <button type="button" className="kho-anh-btn" title={'Bấm để tải ' + name} onClick={() => onTai(name)}>
      <img className={'kho-img' + (nho ? ' sm' : '')} src={url} alt={'Ảnh ' + name} loading="lazy" />
    </button>
  )
}
