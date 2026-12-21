import { useState } from 'react'

import api from '../../lib/api'
import { isValidUploadResponse, validateUploadVideoFile } from '../../lib/upload'
import { youtubeEmbedUrl, youtubeId } from '../../lib/youtube'

/**
 * Field video untuk panel admin: pratinjau bisa diputar, tombol unggah
 * (langsung ke /admin/upload type=video folder=settings), dan tombol hapus.
 * Sepasang dengan ImageField, tapi validasi dan endpoint mengarah ke jalur
 * video di backend (batas ukuran jauh lebih besar dari gambar).
 */
export default function VideoField({ value, onChange, label }) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)

  const hasValue = Boolean(value) && value !== 'null' && value !== 'undefined'
  const ytId = hasValue ? youtubeId(value) : null
  const [ytInput, setYtInput] = useState(ytId ? value : '')
  const [ytError, setYtError] = useState(null)

  const applyYoutube = () => {
    const link = ytInput.trim()
    if (link === '') return
    if (!youtubeId(link)) {
      setYtError('Link YouTube tidak dikenali. Contoh: https://www.youtube.com/watch?v=xxxxxxxxxxx atau https://youtu.be/xxxxxxxxxxx')
      return
    }
    setYtError(null)
    setError(null)
    onChange(link)
  }

  const handleUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const sizeError = validateUploadVideoFile(file)
    if (sizeError) {
      setError(sizeError)
      event.target.value = ''
      return
    }

    setUploading(true)
    setError(null)

    const formData = new FormData()
    formData.append('file', file)
    formData.append('folder', 'settings')
    formData.append('type', 'video')

    try {
      const { data } = await api.post(route('admin.upload'), formData)

      if (!isValidUploadResponse(data)) {
        setError('Gagal mengunggah video. Coba lagi.')
        return
      }

      onChange(data.url)
    } catch (err) {
      setError(err.response?.data?.message ?? 'Gagal mengunggah video.')
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  return (
    <div className="max-w-sm">
      <div className="relative grid aspect-video w-full place-items-center overflow-hidden rounded-lg border border-ink/10 bg-sand/60">
        {ytId ? (
          <iframe
            src={youtubeEmbedUrl(ytId, { autoplay: false })}
            title="Pratinjau YouTube"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="h-full w-full border-0"
          />
        ) : hasValue ? (
          <video src={value} controls className="h-full w-full object-cover" />
        ) : (
          <span className="px-2 text-center text-[12px] text-muted">Belum ada video</span>
        )}

        {uploading && (
          <div className="absolute inset-0 grid place-items-center bg-white/70 text-[12px] font-medium text-ink">Mengunggah…</div>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center rounded-md border border-gold/50 bg-white px-3 py-1.5 text-[12px] font-medium text-gold transition hover:bg-gold hover:text-ivory">
          {uploading ? 'Mengunggah…' : hasValue && !ytId ? 'Ganti video' : 'Unggah video'}
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            onChange={handleUpload}
            disabled={uploading}
            className="hidden"
          />
        </label>

        {hasValue && (
          <button
            type="button"
            onClick={() => {
              onChange('')
              setYtInput('')
            }}
            className="rounded-md px-3 py-1.5 text-[12px] font-medium text-ink/60 transition hover:bg-red-50 hover:text-red-700"
          >
            Hapus
          </button>
        )}

        <span className="text-[11px] text-muted">MP4/WEBM/MOV, maks. 50 MB</span>
      </div>

      {error && <p className="mt-1.5 text-[12px] text-red-700">{error}</p>}

      <div className="mt-3">
        <p className="text-[12px] font-medium text-ink/70">atau pakai link YouTube</p>
        <div className="mt-1.5 flex gap-2">
          <input
            type="url"
            value={ytInput}
            onChange={(e) => {
              setYtInput(e.target.value)
              setYtError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                applyYoutube()
              }
            }}
            placeholder="https://youtu.be/…"
            className="min-w-0 flex-1 rounded-md border border-ink/15 bg-white px-3 py-1.5 text-[13px] focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold"
          />
          <button
            type="button"
            onClick={applyYoutube}
            className="shrink-0 rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-ivory transition hover:bg-ink/85"
          >
            Pakai link
          </button>
        </div>
        {ytError && <p className="mt-1.5 text-[12px] text-red-700">{ytError}</p>}
        {ytId && <p className="mt-1.5 text-[11px] text-muted">Video dari YouTube — diputar otomatis tanpa suara di situs.</p>}
      </div>
    </div>
  )
}
