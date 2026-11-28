import { useEffect, useRef } from 'react';

export function useScrollReveal() {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !('IntersectionObserver' in window)) return;
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.dataset.reveal = 'visible';
      observer.disconnect();
    }, { threshold: 0.1 });

    function sync() {
      observer.disconnect();
      if (motion.matches) {
        element.dataset.reveal = 'waiting';
        observer.observe(element);
      } else {
        delete element.dataset.reveal;
      }
    }

    sync();
    motion.addEventListener('change', sync);
    return () => {
      motion.removeEventListener('change', sync);
      observer.disconnect();
      delete element.dataset.reveal;
    };
  }, []);

  return ref;
}
