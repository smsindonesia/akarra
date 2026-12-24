import { Link } from '@inertiajs/react'

import logo from '../../../images/logo-akarra.png'
import { useLanguage } from '../../context/LanguageContext'

// Navbar pakai "lg" supaya logo di pojok kiri atas lebih menonjol,
// footer dan drawer tetap "md" karena ruangnya lebih sempit.
const sizes = {
  md: { text: 'text-xl', mark: 'h-8 w-8' },
  lg: { text: 'text-2xl xl:text-3xl', mark: 'h-14 w-14 sm:h-16 sm:w-16' },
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
