import Icon from './Icon'

/**
 * Tombol panah galeri (sebelumnya / berikutnya) dengan ikon SVG, bukan
 * karakter teks ‹ › — glyph teks tidak pernah benar-benar di tengah kotak
 * karena metrik font, itu yang membuat panah terlihat miring/tidak rapi.
 *
 * tone 'light' untuk di atas latar terang (canvas), 'dark' untuk di atas foto.
 * Ukuran 44px menjaga target sentuh tetap nyaman di ponsel.
 */
const tones = {
  light:
    'border-ink/15 bg-canvas text-ink shadow-[0_6px_18px_-8px_rgba(28,25,23,0.35)] hover:border-gold hover:bg-gold hover:text-ivory',
  dark: 'border-ivory/35 bg-dark/35 text-ivory backdrop-blur-sm hover:border-ivory hover:bg-ivory hover:text-dark',
}

export default function SlideButton({ direction = 'next', tone = 'light', label, className = '', ...props }) {
  const isPrev = direction === 'prev'

  return (
    <button
      type="button"
      aria-label={label ?? (isPrev ? 'Foto sebelumnya' : 'Foto berikutnya')}
      className={`inline-grid h-11 w-11 shrink-0 place-items-center border transition-[background-color,border-color,color] duration-300 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-gold ${tones[tone]} ${className}`}
      {...props}
    >
      <Icon name={isPrev ? 'chevronLeft' : 'chevronRight'} className="h-[18px] w-[18px]" strokeWidth={1.5} round />
    </button>
  )
}
