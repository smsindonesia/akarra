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
    text: 'text-xl sm:text-2xl 2xl:text-[2rem]',
    mark: 'h-9 w-9 sm:h-10 sm:w-10 xl:h-11 xl:w-11 2xl:h-12 2xl:w-12',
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
