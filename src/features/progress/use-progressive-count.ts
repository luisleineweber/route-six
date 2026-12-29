import { useCallback, useEffect, useRef, useState } from 'react';

export const firstBatchSize = 24;

export function useProgressiveCount(total: number, resetKey: string) {
  const button = useRef<HTMLButtonElement>(null);
  const [progress, setProgress] = useState({ resetKey, count: firstBatchSize });
  const count = progress.resetKey === resetKey ? progress.count : firstBatchSize;
  if (progress.resetKey !== resetKey) setProgress({ resetKey, count });

  // Ignore stale observations after a filter change or a concurrent button click.
  const showMore = useCallback(() => {
    setProgress(current => current.resetKey === resetKey && current.count === count
      ? { resetKey, count: count + firstBatchSize }
      : current);
  }, [resetKey, count]);

  useEffect(() => {
    const target = button.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && !target.matches(':focus')) showMore();
    }, { rootMargin: '400px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [showMore, total]);

  return { renderedCount: Math.min(count, total), button, showMore };
}
