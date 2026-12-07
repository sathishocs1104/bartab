import { useEffect } from 'react';

// Visual viewport also shrinks for the keyboard on browsers that keep the layout viewport fixed.
export default function ViewportLayout() {
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      document.documentElement.style.setProperty('--visible-height', `${viewport?.height ?? window.innerHeight}px`);
      const editing = document.activeElement?.matches('input, textarea, [contenteditable="true"]');
      const keyboardOpen = editing && viewport && viewport.scale === 1 && window.innerHeight - viewport.height > 150;
      document.documentElement.toggleAttribute('data-keyboard-open', !!keyboardOpen);
    };
    update();
    viewport?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
      document.documentElement.style.removeProperty('--visible-height');
      document.documentElement.removeAttribute('data-keyboard-open');
    };
  }, []);
  return null;
}
