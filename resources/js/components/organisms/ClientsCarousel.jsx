import { useEffect, useState } from 'react'

import SectionHead from '../molecules/SectionHead'
import { useLanguage } from '../../context/LanguageContext'

/**
 * Strip logo klien yang bergeser otomatis tanpa henti (marquee) — beda dari
 * CoverflowGallery (satu foto besar di tengah bergantian): logo seragam lebih pas ditampilkan sebagai barisan berjalan.
 *
 * Daftar logo digandakan sekali supaya track sepanjang 200% bisa
 * translateX(-50%) tanpa lompatan saat loop (lihat .animate-marquee di
 * app.css). Kalau prefers-reduced-motion aktif, logo tampil diam satu baris
 * saja — tidak digandakan, tidak berjalan.
 */
export default function ClientsCarousel({ logos = [] }) {
  const { t } = useLanguage()
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])

  const items = logos.filter(Boolean)

  if (items.length === 0) return null

  // Satu putaran minimal ~8 logo supaya strip selalu memenuhi layar lebar
  // (dengan 3–4 logo saja, separuh kanan layar sempat kosong). Lalu
  // digandakan untuk loop -50% yang mulus.
  const round = []
  while (round.length < Math.max(8, items.length)) round.push(...items)
  const track = reducedMotion ? items : [...round, ...round]

  return (
    <section className="section">
      <div className="shell">
        <SectionHead title={t('homeClientsTitle')} align="center" eyebrow={t('homeClientsEyebrow')} />
      </div>

      <div
        className="mt-16 overflow-hidden [-webkit-mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
      >
        <div
          className={
            reducedMotion
              ? 'flex flex-wrap items-center justify-center'
              : 'animate-marquee flex w-max items-center hover:[animation-play-state:paused] focus-within:[animation-play-state:paused]'
          }
        >
          {track.map((logo, i) => (
            // Kotak seragam + padding (bukan gap) supaya jarak antar logo sama
            // persis dan loop -50% tidak meleset. Logo tampil berwarna penuh.
            <div key={i} className="flex h-20 w-40 shrink-0 items-center justify-center px-6 md:h-28 md:w-56 md:px-8" aria-hidden={i >= items.length}>
              <img
                src={logo}
                alt=""
                draggable={false}
                className="max-h-full max-w-full object-contain transition-transform duration-300 hover:scale-105"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
