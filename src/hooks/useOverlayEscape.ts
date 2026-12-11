import { useEffect, useRef } from 'react';

/**
 * Escape closes only the topmost overlay. Modals and slide panels portal to <body> in open order,
 * so the last `[data-overlay-layer]` in the document is the one the user sees.
 */
export function useOverlayEscape<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const layers = document.querySelectorAll('[data-overlay-layer]');
      if (layers[layers.length - 1] !== ref.current) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return ref;
}
