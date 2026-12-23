import { useEffect, type FocusEvent, type KeyboardEvent, type RefObject } from 'react';

/** Closes a details menu on Escape, on a press outside, and when focus leaves it. */
export function useDetailsMenu(details: RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !details.current?.contains(event.target)) details.current?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [details]);
  const close = () => { details.current?.removeAttribute('open'); details.current?.querySelector('summary')?.focus(); };
  return {
    close,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'Escape' && details.current?.open) { event.preventDefault(); event.stopPropagation(); close(); }
    },
    onBlur: (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) details.current?.removeAttribute('open');
    },
  };
}
