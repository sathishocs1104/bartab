import { useEffect } from 'react';

// Visual viewport also shrinks for the keyboard on browsers that keep the layout viewport fixed.
export default function ViewportLayout() {
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      document.documentElement.style.setProperty('--visible-height', `${viewport?.height ?? window.innerHeight}px`);
    };
    update();
    viewport?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
      document.documentElement.style.removeProperty('--visible-height');
    };
  }, []);
  return null;
}
