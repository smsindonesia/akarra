/**
 * Mengambil ID video dari berbagai bentuk link YouTube:
 * youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID,
 * youtube.com/embed/ID, youtube.com/live/ID. Bukan link YouTube → null.
 */
export function youtubeId(url) {
  if (typeof url !== 'string' || url.trim() === '') return null

  let parsed
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }

  const host = parsed.hostname.replace(/^www\.|^m\./, '')
  let id = null

  if (host === 'youtu.be') {
    id = parsed.pathname.slice(1).split('/')[0]
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v')
    } else {
      const match = parsed.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/)
      id = match ? match[2] : null
    }
  }

  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

/** Link embed: putar otomatis tanpa suara & berulang, seperti video unggahan. */
export function youtubeEmbedUrl(id, { autoplay = true } = {}) {
  const params = new URLSearchParams({
    rel: '0',
    playsinline: '1',
    modestbranding: '1',
    loop: '1',
    playlist: id,
    ...(autoplay ? { autoplay: '1', mute: '1' } : {}),
  })

  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`
}
