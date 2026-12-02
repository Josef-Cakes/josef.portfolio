import { useEffect, type RefObject } from 'react';

// Bring selected editorial landmarks into view as the visitor discovers the work.
// The base state is always visible, even without JavaScript or IntersectionObserver.
const landmarks = [
  '.home-work-heading', '.home-showcase',
  '#about-title', '#background-title', '#contact-title',
  '.projects-section-heading', '.capstone-case-section h2', '.story-intro h2',
].join(',');

export function ScrollMotion({mainRef, pageKey}: {mainRef: RefObject<HTMLElement | null>; pageKey: string}) {
  useEffect(() => {
    const main = mainRef.current;
    if (!main || typeof IntersectionObserver === 'undefined' || !Element.prototype.animate) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) return;

    const animations = new Set<Animation>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        observer.unobserve(element);
        // A keyboard user's focus must never move or fade while they interact.
        if (element.contains(document.activeElement)) continue;
        const animation = element.animate([
          {opacity: .9, transform: 'translate3d(0, 8px, 0)'},
          {opacity: 1, transform: 'translate3d(0, 0, 0)'},
        ], {duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)'});
        animations.add(animation);
        animation.onfinish = () => animations.delete(animation);
      }
    }, {rootMargin: '0px 0px -8% 0px', threshold: 0.01});

    // Already-visible content is left alone on page entry and history restoration.
    main.querySelectorAll<HTMLElement>(landmarks).forEach(element => {
      if (element.getBoundingClientRect().top >= window.innerHeight) observer.observe(element);
    });
    const cancelMotion = () => { animations.forEach(animation => animation.cancel()); animations.clear(); };
    const onPreferenceChange = () => { if (preference.matches) { observer.disconnect(); cancelMotion(); } };
    const onFocus = () => cancelMotion();
    preference.addEventListener('change', onPreferenceChange);
    main.addEventListener('focusin', onFocus);
    return () => {
      observer.disconnect();
      cancelMotion();
      preference.removeEventListener('change', onPreferenceChange);
      main.removeEventListener('focusin', onFocus);
    };
  }, [mainRef, pageKey]);
  return null;
}
