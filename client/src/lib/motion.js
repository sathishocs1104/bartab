import { useEffect, useRef } from 'react';

// Animate existing DOM: tab changes never remount forms or reset their local state.
export function usePanelMotion(value) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = ref.current.animate([
      { opacity: 0.55, transform: 'translateY(5px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 180, easing: 'cubic-bezier(.2,.75,.25,1)' });
    return () => animation.cancel();
  }, [value]);
  return ref;
}

// Move only the horizontal category rail; never jump the page or keyboard viewport.
export function revealCategory(button) {
  const rail = button.parentElement;
  const item = button.getBoundingClientRect();
  const bounds = rail.getBoundingClientRect();
  const delta = item.left < bounds.left + 12 ? item.left - bounds.left - 12
    : item.right > bounds.right - 12 ? item.right - bounds.right + 12 : 0;
  if (delta) rail.scrollBy({ left: delta, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
