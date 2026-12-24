import { Link } from '@inertiajs/react'

import logo from '../../../images/logo-akarra-mark.png'
import { useLanguage } from '../../context/LanguageContext'

// logo-akarra-mark.png itu versi logo-akarra.png yang sudah dipotong rapat.
// File aslinya separuhnya ruang transparan, jadi dulu h-8 cuma tampil sekitar 16px.
// Ukuran "md" sengaja dibuat setara tampilan lama untuk footer dan drawer,
// sedangkan navbar pakai "lg" supaya logo di pojok kiri atas benar-benar menonjol.
const sizes = {
  md: { text: 'text-xl', mark: 'h-4 w-4' },
  lg: {
    text: 'text-2xl xl:text-3xl 2xl:text-4xl',
    mark: 'h-11 w-11 sm:h-12 sm:w-12 xl:h-14 xl:w-14 2xl:h-16 2xl:w-16',
  },
}

export default function Logo({ tone = 'ink', size = 'md', className = '' }) {
  const { t } = useLanguage()
  const tones = { ink: 'text-ink', invert: 'text-ivory' }
  const { text, mark } = sizes[size]

  return (
    <Link
      href={route('home')}
      className={`flex items-center gap-3 font-display ${text} font-normal uppercase tracking-[0.42em] ${tones[tone]} ${className}`}
      aria-label={t('logoHomeAria')}
    >
      <img src={logo} alt="" className={`${mark} shrink-0`} />
      Akarra
    </Link>
  )
}
