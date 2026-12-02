import { Children, useId, useLayoutEffect, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent, ReactNode } from 'react'
import './project-carousel.css'

type ProjectCarouselProps = {
  label: string
  children: ReactNode
}

export function ProjectCarousel({ label, children }: ProjectCarouselProps) {
  const trackRef = useRef<HTMLUListElement>(null)
  const trackId = useId()
  const itemCount = Children.count(children)
  const [{ canGoBack, canGoForward }, setEdges] = useState({ canGoBack: false, canGoForward: false })

  function updateEdges() {
    const track = trackRef.current
    if (!track) return

    const canGoBack = track.scrollLeft > 1
    const canGoForward = track.scrollWidth - track.clientWidth - track.scrollLeft > 1
    setEdges(previous => previous.canGoBack === canGoBack && previous.canGoForward === canGoForward
      ? previous
      : { canGoBack, canGoForward })
  }

  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track) return

    updateEdges()
    const observer = new ResizeObserver(updateEdges)
    observer.observe(track)
    return () => observer.disconnect()
  }, [itemCount])

  function moveBySlide(direction: -1 | 1) {
    const track = trackRef.current
    if (!track) return

    const slides = Array.from(track.children) as HTMLLIElement[]
    const current = track.scrollLeft
    const end = track.scrollWidth - track.clientWidth
    if (!slides.length || (direction === 1 ? end - current <= 1 : current <= 1)) return

    const starts = slides.map(slide => slide.offsetLeft - slides[0].offsetLeft)
    const next = direction === 1
      ? starts.find(start => start > current + 1) ?? end
      : starts.reverse().find(start => start < current - 1) ?? 0

    track.scrollTo({ left: Math.min(next, end) })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      moveBySlide(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  function revealFocusedCard(event: FocusEvent<HTMLUListElement>) {
    const track = event.currentTarget
    const slide = event.target.closest<HTMLLIElement>('.project-carousel-slide')
    const first = track.firstElementChild as HTMLLIElement | null
    if (!slide || !first) return

    const cardBounds = slide.getBoundingClientRect()
    const trackBounds = track.getBoundingClientRect()
    if (cardBounds.left < trackBounds.left || cardBounds.right > trackBounds.right) {
      track.scrollTo({ left: slide.offsetLeft - first.offsetLeft })
    }
  }

  return (
    <div className="project-carousel" role="region" aria-roledescription="carousel" aria-label={label}>
      {itemCount > 1 && <div className="project-carousel-controls"
        data-overflowing={canGoBack || canGoForward} data-fits-wide={itemCount <= 4}>
        <button type="button" aria-label={`Previous ${label}`} aria-controls={trackId} aria-disabled={!canGoBack} onClick={() => moveBySlide(-1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m14 6-6 6 6 6" />
          </svg>
        </button>
        <button type="button" aria-label={`Next ${label}`} aria-controls={trackId} aria-disabled={!canGoForward} onClick={() => moveBySlide(1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m10 6 6 6-6 6" />
          </svg>
        </button>
      </div>}
      <ul className="project-carousel-track" id={trackId} ref={trackRef} role="list" tabIndex={0} onScroll={updateEdges} onKeyDown={handleKeyDown} onFocusCapture={revealFocusedCard}>
        {Children.map(children, child => <li className="project-carousel-slide">{child}</li>)}
      </ul>
    </div>
  )
}
