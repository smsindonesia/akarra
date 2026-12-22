import { useEffect, useRef, useState } from 'react'

import Figure from '../atoms/Figure'
import SlideButton from '../atoms/SlideButton'

const MAX_PHOTOS = 10
const SLIDE_INTERVAL_MS = 3000
const DRAG_THRESHOLD_PX = 50
const SPACING_PERCENT = 62
// Gerakan kecil di bawah ini dianggap klik, bukan geser — supaya tombol
// panah & klik foto samping tetap berfungsi.
const DRAG_START_PX = 6

/** Jarak berputar terpendek (bisa negatif) dari `current` ke index `i`, hasilnya dipakai untuk transform tiap slide — inilah yang membuat loop dari foto terakhir ke foto pertama terasa mulus, bukan lompat. */
function circularOffset(i, current, length) {
  let diff = i - current
  const half = length / 2
  if (diff > half) diff -= length
  if (diff < -half) diff += length
  return diff
}

/**
 * Galeri "coverflow": satu foto besar di tengah, foto-foto lain mengintip
 * (peek) di kiri/kanan dengan skala, opacity, dan kemiringan 3D yang
 * berkurang sesuai jaraknya dari tengah. Auto-geser tiap 3 detik, infinite
 * loop, dan bisa digeser manual lewat drag/swipe atau tombol panah.
 *
 * Maksimal 10 foto pertama dari `images` yang ditampilkan — bukan sumber
 * data baru, hanya cara menampilkan array yang sama.
 */
export default function CoverflowGallery({ images = [], alt = '' }) {
  const photos = images.slice(0, MAX_PHOTOS)

  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [dragPercent, setDragPercent] = useState(0)
  const dragRef = useRef({ startX: 0, width: 1, pointerId: null, active: false })
  const containerRef = useRef(null)
  const reducedMotionRef = useRef(false)

  useEffect(() => {
    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])

  // Reset ke slide pertama kalau daftar gambarnya berganti (mis. admin baru
  // saja mengubah galeri, atau berpindah halaman).
  // Dibandingkan per isi (bukan per referensi array) — array baru dengan isi
  // sama di setiap render tidak boleh me-reset slide ke awal.
  const imagesKey = images.join('|')
  useEffect(() => {
    setIndex(0)
  }, [imagesKey])

  useEffect(() => {
    if (photos.length <= 1 || paused || reducedMotionRef.current) return undefined

    const id = setInterval(() => {
      setIndex((current) => (current + 1) % photos.length)
    }, SLIDE_INTERVAL_MS)

    return () => clearInterval(id)
  }, [photos.length, paused])

  if (photos.length === 0) return null

  const goTo = (next) => {
    setIndex(((next % photos.length) + photos.length) % photos.length)
  }

  const endDrag = (deltaXOverride) => {
    const wasDragging = dragRef.current.active
    dragRef.current.active = false
    dragRef.current.pointerId = null

    if (!wasDragging) return
    dragRef.current.suppressClick = true
    setTimeout(() => {
      dragRef.current.suppressClick = false
    }, 0)

    // Dibaca dari ref, bukan state: kalau geser cepat, pointerup bisa datang
    // sebelum state dragPercent sempat ter-render.
    const deltaX = deltaXOverride ?? dragRef.current.deltaX ?? 0

    if (deltaX <= -DRAG_THRESHOLD_PX) {
      goTo(index + 1)
    } else if (deltaX >= DRAG_THRESHOLD_PX) {
      goTo(index - 1)
    }

    setDragging(false)
    setDragPercent(0)
    // Kursor masih di atas galeri → tetap jeda (sama seperti hover biasa).
    setPaused(dragRef.current.hovering === true)
  }

  // Pointer belum "ditangkap" saat ditekan: kalau langsung ditangkap,
  // klik pada tombol panah/foto samping dialihkan ke container dan
  // onClick tombol tidak pernah terpanggil (ini penyebab tombol slide
  // tidak berfungsi). Drag baru dimulai setelah jari/kursor bergeser.
  const onPointerDown = (e) => {
    if (photos.length <= 1) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (e.target.closest?.('[data-gallery-control]')) return
    dragRef.current = {
      ...dragRef.current,
      startX: e.clientX,
      width: containerRef.current?.offsetWidth || 1,
      pointerId: e.pointerId,
      active: false,
      deltaX: 0,
    }
  }

  const onPointerMove = (e) => {
    const drag = dragRef.current
    if (drag.pointerId !== e.pointerId) return
    const deltaX = e.clientX - drag.startX

    if (!drag.active) {
      if (Math.abs(deltaX) < DRAG_START_PX) return
      drag.active = true
      setDragging(true)
      setPaused(true)
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }

    drag.deltaX = deltaX
    setDragPercent((deltaX / drag.width) * 100)
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') goTo(index - 1)
    if (e.key === 'ArrowRight') goTo(index + 1)
  }

  const showControls = photos.length > 1
  const liveOffset = dragging ? dragPercent / 100 : 0

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={alt}
      tabIndex={0}
      className="relative w-full touch-pan-y select-none overflow-hidden outline-none [perspective:1400px]"
      onMouseEnter={() => {
        dragRef.current.hovering = true
        setPaused(true)
      }}
      onMouseLeave={() => {
        dragRef.current.hovering = false
        setPaused(false)
        if (dragRef.current.active) endDrag(0)
        else dragRef.current.pointerId = null
      }}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => endDrag()}
      onPointerCancel={() => endDrag(0)}
      onClickCapture={(e) => {
        // Klik yang muncul di akhir gerakan geser jangan dianggap klik foto.
        if (dragRef.current.suppressClick) {
          e.stopPropagation()
          dragRef.current.suppressClick = false
        }
      }}
    >
      <div
        className="relative mx-auto aspect-[16/10] [transform-style:preserve-3d]"
        style={{ width: 'clamp(240px, 70%, 620px)' }}
      >
        {photos.map((src, i) => {
          const v = circularOffset(i, index, photos.length) - liveOffset
          const abs = Math.min(Math.abs(v), 3)
          const scale = Math.max(1 - abs * 0.22, 0.56)
          const opacity = Math.max(1 - abs * 0.45, 0)
          const rotateY = -Math.sign(v) * Math.min(Math.abs(v), 1) * 22
          const translateX = v * SPACING_PERCENT
          const isCenter = Math.abs(v) < 0.5

          return (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              aria-hidden={!isCenter}
              onClick={() => !isCenter && goTo(i)}
              className={`absolute inset-0 ${isCenter ? 'cursor-default' : 'cursor-pointer'}`}
              style={{
                transform: `translateX(${translateX}%) scale(${scale}) rotateY(${rotateY}deg)`,
                opacity,
                zIndex: Math.round(100 - abs * 10),
                transition: dragging
                  ? 'none'
                  : 'transform 0.7s var(--ease-editorial), opacity 0.7s var(--ease-editorial)',
                pointerEvents: opacity < 0.05 ? 'none' : 'auto',
              }}
            >
              <Figure src={src} alt={`${alt} ${i + 1}`} ratio="h-full" className="h-full shadow-[0_20px_45px_-20px_rgba(28,25,23,0.35)]" />
            </button>
          )
        })}
      </div>

      {showControls && (
        <div className="mt-10 flex items-center justify-center gap-6">
          <SlideButton direction="prev" data-gallery-control onClick={() => goTo(index - 1)} />
          <div className="flex w-44 items-center gap-3" aria-live="polite">
            <span className="font-display text-lg tabular-nums text-ink">{String(index + 1).padStart(2, '0')}</span>
            <span className="relative h-px flex-1 bg-ink/15" aria-hidden="true">
              <span
                className="absolute inset-y-0 left-0 bg-gold transition-[width] duration-700 ease-[var(--ease-editorial)]"
                style={{ width: `${((index + 1) / photos.length) * 100}%` }}
              />
            </span>
            <span className="font-display text-lg tabular-nums text-ink/40">{String(photos.length).padStart(2, '0')}</span>
          </div>
          <SlideButton direction="next" data-gallery-control onClick={() => goTo(index + 1)} />
        </div>
      )}
    </div>
  )
}
