import Button from '../atoms/Button'
import Figure from '../atoms/Figure'
import SectionHead from '../molecules/SectionHead'
import useReveal from '../../hooks/useReveal'
import { youtubeEmbedUrl, youtubeId } from '../../lib/youtube'

/**
 * Section video lebar dengan judul & subjudul rata tengah di atasnya —
 * sesuai referensi Figma.
 *
 * Tanpa `video` terisi, tampil gambar statis dengan tombol putar dekoratif
 * (belum ada video, jadi tidak ada apa pun yang bisa diputar). Begitu admin
 * mengunggah video, elemen <video> diputar otomatis (bisu, sesuai kebijakan
 * autoplay browser) dan berulang — pengunjung tidak perlu klik apa pun.
 * `video` juga boleh berupa link YouTube — ditampilkan sebagai embed YouTube.
 */
export default function StoryFeature({ title, body, image, video, ctaLabel, ctaTo }) {
  const ref = useReveal()
  const ytId = youtubeId(video)

  return (
    <section className="section">
      <div ref={ref} className="reveal shell">
        <SectionHead title={title} body={body} align="center" />

        <div className="relative mt-16 overflow-hidden">
          {ytId ? (
            <div className="relative aspect-[16/9] w-full bg-ink md:aspect-[16/9.5]">
              <iframe
                src={youtubeEmbedUrl(ytId)}
                title={title || 'Video'}
                loading="lazy"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="absolute inset-0 h-full w-full border-0"
              />
            </div>
          ) : video ? (
            <video
              src={video}
              poster={image}
              autoPlay
              muted
              loop
              playsInline
              controls
              className="aspect-[16/9] w-full bg-ink object-cover md:aspect-[16/9.5]"
            />
          ) : (
            <>
              <Figure src={image} alt={title} ratio="aspect-[16/9] md:aspect-[16/9.5]" />

              <div className="absolute inset-0 flex items-center justify-center bg-ink/40">
                <span className="grid size-20 place-items-center rounded-xl border-2 border-ivory/40 bg-ink/10 backdrop-blur-[2px]">
                  <svg viewBox="0 0 24 24" className="ml-1 h-6 w-6 fill-ivory">
                    <path d="M6 4l14 8-14 8V4z" />
                  </svg>
                </span>
              </div>
            </>
          )}
        </div>

        {ctaLabel && (
          <div className="mt-10 flex justify-center">
            <Button to={ctaTo ?? route('ecosystem')} variant="quiet">
              {ctaLabel}
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
